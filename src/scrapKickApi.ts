import axios, { isAxiosError } from 'axios';
import UserAgent from 'user-agents';
import { writeFileSync, readFileSync } from 'fs';
import { StoredVods } from './types';
import { sendMessage } from './bot';
import config from '../config.json';

interface Vods {
  data: {
    id: string;
  }[];
}

interface Vod {
  data: {
    title: string;
    start_time: string;
    id: string;
    recording_url: string;
  };
}

const headers = { 'User-Agent': new UserAgent().toString() };

const scrapKickApi = async (channel_id: string) => {
  try {
    const vods = await axios.get<Vods>(
      `https://web.kick.com/api/v1/channels/${channel_id}/videos`,
      { headers }
    );

    const oldVods: StoredVods = JSON.parse(readFileSync('vods_api.json', 'utf8'));
    const oldVodsIds = oldVods.map((vod) => vod.id);
    const vodsIds = new Set(vods.data.data.map((vod) => vod.id));

    const newVodsIds = [...new Set(vodsIds).difference(new Set(oldVodsIds))];

    const newVods: StoredVods = [];

    for (const id of newVodsIds) {
      const response = await axios.get<Vod>(
        `https://web.kick.com/api/v1/channels/${channel_id}/videos/${id}`,
        { headers }
      );

      const vod = response.data.data;

      newVods.push({
        title: vod.title,
        start_time: vod.start_time.replace('T', ' ').replace('Z', ''),
        id: vod.id,
        url: vod.recording_url,
      });
    }

    if (newVods.length > 0) {
      const flags =
        config.channels.find(
          (channel) => channel.platform === 'kick' && channel.channel_id === channel_id
        )?.flags || [];

      newVods.forEach((vod) => {
        if (flags.includes('notify')) {
          sendMessage(`${vod.title}\n<code>${vod.url}</code>`);
        }
      });

      writeFileSync('vods_api.json', JSON.stringify([...newVods, ...oldVods], null, 2));
    }
  } catch (error) {
    if (isAxiosError(error)) {
      console.log(error.message);
    }
  }
};

export default scrapKickApi;
