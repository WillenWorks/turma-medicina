// web-push 4.x não traz tipos; só o que o projeto usa.
declare module 'web-push' {
  export interface PushSubscription {
    endpoint: string
    keys: { p256dh: string; auth: string }
  }
  export interface RequestOptions {
    TTL?: number
    urgency?: 'very-low' | 'low' | 'normal' | 'high'
    timeout?: number
    vapidDetails?: { subject: string; publicKey: string; privateKey: string }
  }
  export interface SendResult {
    statusCode: number
    body: string
    headers: Record<string, string>
  }
  export class WebPushError extends Error {
    statusCode: number
    body: string
  }
  export function sendNotification(subscription: PushSubscription, payload?: string | Buffer | null, options?: RequestOptions): Promise<SendResult>
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string }
}
