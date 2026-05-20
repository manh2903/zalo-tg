import { Telegraf } from 'telegraf';
import https from 'https';
import http from 'http';
import { config } from '../config.js';

// Force IPv4 to avoid ETIMEDOUT on systems where IPv6 is blocked/unreachable
const agent = new https.Agent({ family: 4 });
const localAgent = new http.Agent({ family: 4 });

const BOT_COMMANDS = [
  { command: 'login',          description: 'Dang nhap Zalo bang QR (Web API)' },
  { command: 'loginweb',       description: 'Dang nhap Zalo bang QR (Web API)' },
  { command: 'loginapp',       description: 'Dang nhap Zalo bang QR (PC App API)' },
  { command: 'search',         description: 'Tim ten, nhom hoac so dien thoai' },
  { command: 'recall',         description: 'Thu hoi tin nhan da gui sang Zalo' },
  { command: 'auto',           description: 'Quan ly auto reply Zalo' },
  { command: 'ai',             description: 'Xem trang thai AI reply' },
  { command: 'topic',          description: 'Quan ly topic: list | info | delete' },
  { command: 'addgroup',       description: 'Tao nhom Zalo moi tu topic hien tai' },
  { command: 'addfriend',      description: 'Gui loi moi ket ban Zalo' },
  { command: 'friendrequests', description: 'Xem va duyet loi moi ket ban dang cho' },
  { command: 'joingroup',      description: 'Tham gia nhom Zalo qua link moi' },
  { command: 'leavegroup',     description: 'Roi nhom Zalo cua topic hien tai' },
  { command: 'status',         description: 'Xem trang thai ket noi va thong ke bridge' },
];

/** Singleton Telegraf bot instance shared across the app. */
export const tgBot = new Telegraf(config.telegram.token, {
  telegram: config.telegram.localServer
    ? { apiRoot: config.telegram.localServer, agent: localAgent }
    : { agent },
});

export async function syncTelegramCommands(): Promise<void> {
  await tgBot.telegram.setMyCommands(BOT_COMMANDS);
}
