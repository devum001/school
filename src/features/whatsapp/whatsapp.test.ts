import { describe, expect, it } from 'vitest';
import { previewTemplate, statusLabel, templateVariables, type WhatsAppTemplate } from './types';
import { isMetaOrigin } from './metaSignup';
import { portalAccess } from '../live/portalAccess';
import { permissionDependencies, permissionGroup } from '../live/permissionChoices';
const template: WhatsAppTemplate = {
  id: 'test',
  name: 'school_notice',
  language: 'en',
  category: 'UTILITY',
  components: [{ type: 'BODY', text: 'Hello {{1}}, notice: {{2}}. Regards {{1}}.' }],
};
describe('school WhatsApp', () => {
  it('previews numbered fields without losing repeated variables or personal names', () => {
    expect(templateVariables(template)).toEqual(['{{1}}', '{{2}}']);
    expect(previewTemplate(template, ['{name}', 'School closes at 2 pm'], 'Rahul')).toBe(
      'Hello Rahul, notice: School closes at 2 pm. Regards Rahul.',
    );
    expect(previewTemplate(template, [], 'Rahul')).toContain('{{1}}');
  });
  it('never treats provider acceptance or an unknown outcome as delivery', () => {
    expect(statusLabel('accepted')).toBe('Accepted by Meta');
    expect(statusLabel('unknown')).toBe('Delivery uncertain');
    expect(statusLabel('delivered')).toBe('Delivered');
  });
  it('accepts only exact Meta origins, not suffix lookalikes', () => {
    expect(isMetaOrigin('https://www.facebook.com')).toBe(true);
    for (const origin of [
      'https://evilfacebook.com',
      'https://facebook.com.evil.test',
      'http://www.facebook.com',
      'null',
    ])
      expect(isMetaOrigin(origin)).toBe(false);
  });
  it('exposes navigation to explicitly authorized school roles and keeps send a manage action', () => {
    expect(portalAccess(['whatsapp.view']).allowed('/notifications')).toBe(true);
    expect(portalAccess(['attendance.self']).allowed('/notifications')).toBe(false);
    expect(permissionGroup('whatsapp.send')).toBe('manage');
    expect(permissionDependencies('whatsapp.send', ['whatsapp.view', 'whatsapp.send'])).toEqual([
      'whatsapp.send',
      'whatsapp.view',
    ]);
  });
});
