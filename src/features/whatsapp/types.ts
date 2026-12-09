export interface WhatsAppDashboard {
  config: { enabled: boolean; appId?: string; configId?: string; version?: string };
  connection: { phone: string; name: string; status: string; tokenExpiresAt?: string } | null;
  billing: { mode: 'meta-direct'; balance: null; currency: null; managerUrl: string };
  usage: { since: string; counts: Record<string, number> };
  classes: { id: string; name: string }[];
  sections: { id: string; classId: string; name: string }[];
}
export interface WhatsAppTemplate {
  id: string;
  name: string;
  language: string;
  category: string;
  components: { type: string; text?: string; format?: string }[];
}
export interface WhatsAppRecipient {
  id: string;
  name: string;
  phone: string | null;
  rawPhone: string;
  personName: string;
}
export interface WhatsAppLog {
  id: string;
  name: string;
  phone: string;
  template: string;
  status: string;
  failure: string;
  createdAt: string;
}
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
export const META_MANAGER = 'https://business.facebook.com/wa/manage/';
export const statusLabel = (status: string) =>
  ({
    queued: 'Queued',
    sending: 'Sending',
    accepted: 'Accepted by Meta',
    sent: 'Sent',
    delivered: 'Delivered',
    read: 'Read',
    failed: 'Failed',
    unknown: 'Delivery uncertain',
    cancelled: 'Cancelled',
    connected: 'Connected',
    connecting: 'Setup incomplete',
    disconnected: 'Disconnected',
    expired: 'Reconnect required',
  })[status] || status;
export const statusTone = (status: string) =>
  ['delivered', 'read', 'connected'].includes(status)
    ? 'green'
    : ['failed', 'expired'].includes(status)
      ? 'red'
      : ['unknown', 'connecting'].includes(status)
        ? 'amber'
        : 'neutral';
export function templateBody(template?: WhatsAppTemplate) {
  return template?.components.find((part) => part.type === 'BODY')?.text || '';
}
export function templateVariables(template?: WhatsAppTemplate) {
  return [...new Set(templateBody(template).match(/{{\d+}}/g) || [])].sort(
    (a, b) => Number(a.slice(2, -2)) - Number(b.slice(2, -2)),
  );
}
export function previewTemplate(
  template: WhatsAppTemplate | undefined,
  values: string[],
  name = 'Parent name',
) {
  return templateBody(template).replace(/{{(\d+)}}/g, (match, position: string) => {
    const value = values[Number(position) - 1];
    return value === '{name}' ? name : value || match;
  });
}
