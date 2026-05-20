import http from 'http';
import path from 'path';
import { ThreadType } from 'zca-js';
import { config } from '../config.js';
import { store } from '../store.js';
import type { ZaloAPI } from '../zalo/types.js';
import { cleanTemp, downloadToTemp } from '../utils/media.js';

interface WebhookAlert {
  status?: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
  startsAt?: string;
  endsAt?: string;
  generatorURL?: string;
}

interface WebhookPayload {
  status?: string;
  title?: string;
  message?: string;
  receiver?: string;
  text?: string;
  imageUrl?: string;
  imageUrls?: string[];
  videoUrl?: string;
  videoUrls?: string[];
  fileUrl?: string;
  fileUrls?: string[];
  alerts?: WebhookAlert[];
  commonLabels?: Record<string, string>;
  commonAnnotations?: Record<string, string>;
  externalURL?: string;
  url?: string;
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        req.destroy(new Error('payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function isAuthorized(req: http.IncomingMessage, url: URL): boolean {
  if (!config.webhook.secret) return true;
  const headerSecret = req.headers['x-grafana-secret'];
  const auth = req.headers.authorization ?? '';
  return headerSecret === config.webhook.secret
    || auth === `Bearer ${config.webhook.secret}`
    || url.searchParams.get('secret') === config.webhook.secret;
}

function getTopicId(url: URL): number {
  const parts = url.pathname.split('/').filter(Boolean);
  const last = parts[parts.length - 1];
  const fromPath = last && /^\d+$/.test(last) ? Number(last) : 0;
  const fromQuery = Number(url.searchParams.get('topicId') ?? 0);
  return fromPath || fromQuery || config.webhook.defaultTopicId;
}

function oneLine(value: string | undefined, fallback = ''): string {
  return (value ?? fallback).replace(/\s+/g, ' ').trim();
}

function uniqueHttpUrls(urls: Array<string | undefined>, limit: number): string[] {
  return [...new Set(urls.filter((url): url is string => typeof url === 'string' && /^https?:\/\//i.test(url)))]
    .slice(0, limit);
}

function getImageUrls(payload: WebhookPayload): string[] {
  const urls = [
    payload.imageUrl,
    ...(Array.isArray(payload.imageUrls) ? payload.imageUrls : []),
  ];
  return uniqueHttpUrls(urls, 5);
}

function getVideoUrls(payload: WebhookPayload): string[] {
  const urls = [
    payload.videoUrl,
    ...(Array.isArray(payload.videoUrls) ? payload.videoUrls : []),
  ];
  return uniqueHttpUrls(urls, 3);
}

function getFileUrls(payload: WebhookPayload): string[] {
  const urls = [
    payload.fileUrl,
    ...(Array.isArray(payload.fileUrls) ? payload.fileUrls : []),
  ];
  return uniqueHttpUrls(urls, 5);
}

function fileNameFromUrl(url: string, fallback: string): string {
  try {
    const parsed = new URL(url);
    const base = path.basename(decodeURIComponent(parsed.pathname));
    return base && base !== '/' ? base : fallback;
  } catch {
    return fallback;
  }
}

function formatWebhookAlert(payload: WebhookPayload): string {
  if (payload.text?.trim()) return payload.text.trim().slice(0, 4000);

  const status = (payload.status ?? 'alert').toUpperCase();
  const title = oneLine(payload.title)
    || oneLine(payload.commonAnnotations?.summary)
    || oneLine(payload.commonLabels?.alertname)
    || 'Webhook alert';

  const lines = [`[${status}] ${title}`];
  if (payload.message) lines.push(oneLine(payload.message));

  const alerts = payload.alerts ?? [];
  const visibleAlerts = alerts.slice(0, 5);
  for (const alert of visibleAlerts) {
    const name = oneLine(alert.labels?.alertname, title);
    const instance = oneLine(alert.labels?.instance);
    const summary = oneLine(alert.annotations?.summary || alert.annotations?.description);
    lines.push('');
    lines.push(`- ${alert.status ?? payload.status ?? 'alert'}: ${name}${instance ? ` (${instance})` : ''}`);
    if (summary) lines.push(`  ${summary}`);
  }
  if (alerts.length > visibleAlerts.length) {
    lines.push(`... and ${alerts.length - visibleAlerts.length} more alert(s)`);
  }

  const url = payload.externalURL || payload.url || alerts.find(a => a.generatorURL)?.generatorURL;
  if (url) {
    lines.push('');
    lines.push(url);
  }

  return lines.join('\n').slice(0, 4000);
}

export function startAlertWebhook(getApi: () => ZaloAPI | null): http.Server | null {
  if (!config.webhook.enabled) return null;

  const server = http.createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      const isAlertPath = url.pathname.startsWith('/grafana/alert')
        || url.pathname.startsWith('/webhook/alert')
        || url.pathname.startsWith('/alert');
      if (req.method !== 'POST' || !isAlertPath) {
        res.writeHead(404).end('not found');
        return;
      }
      if (!isAuthorized(req, url)) {
        res.writeHead(401).end('unauthorized');
        return;
      }

      const topicId = getTopicId(url);
      const entry = topicId ? store.getEntryByTopic(topicId) : undefined;
      if (!entry) {
        res.writeHead(400).end(`unknown topicId ${topicId || '(missing)'}`);
        return;
      }

      const api = getApi();
      if (!api) {
        res.writeHead(503).end('zalo not connected');
        return;
      }

      const raw = await readBody(req);
      const payload = raw ? JSON.parse(raw) as WebhookPayload : {};
      const text = formatWebhookAlert(payload);
      const threadType = entry.type === 1 ? ThreadType.Group : ThreadType.User;
      const mediaUrls = [
        ...getImageUrls(payload).map(url => ({ url, kind: 'image' as const })),
        ...getVideoUrls(payload).map(url => ({ url, kind: 'video' as const })),
        ...getFileUrls(payload).map(url => ({ url, kind: 'file' as const })),
      ].slice(0, 5);
      const localPaths: string[] = [];
      try {
        for (const media of mediaUrls) {
          try {
            const fileName = media.kind === 'video'
              ? `webhook_${Date.now()}.mp4`
              : media.kind === 'image'
                ? `webhook_${Date.now()}.jpg`
                : fileNameFromUrl(media.url, `webhook_${Date.now()}.bin`);
            localPaths.push(await downloadToTemp(media.url, fileName));
          } catch (err) {
            console.warn(`[AlertWebhook] Failed to download ${media.kind} ${media.url}:`, err);
          }
        }

        if (localPaths.length > 0) {
          await api.sendMessage(
            { msg: text, attachments: localPaths },
            entry.zaloId,
            threadType,
          );
        } else {
          await api.sendMessage(
            { msg: text },
            entry.zaloId,
            threadType,
          );
        }
      } finally {
        for (const localPath of localPaths) await cleanTemp(localPath);
      }
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true }));
      console.log(`[AlertWebhook] Forwarded to Zalo ${entry.zaloId} via topic ${topicId} (${localPaths.length} attachment(s))`);
    })().catch((err: unknown) => {
      console.error('[AlertWebhook] Error:', err);
      if (!res.headersSent) res.writeHead(500);
      res.end('error');
    });
  });

  server.listen(config.webhook.port, () => {
    console.log(`[AlertWebhook] Listening on port ${config.webhook.port}`);
  });
  return server;
}

export const startGrafanaWebhook = startAlertWebhook;
