import { expect, it } from 'vitest';
import { orderedClasses, orderedSections } from './schoolLabels';

it('orders numeric class labels naturally across prefixes, pre-primary, and suffixes without mutating the source', () => {
  const classes = [
    'Class 12',
    '2nd',
    'Grade 10',
    'Class 1',
    'UKG',
    'Nursery',
    'LKG',
    'Class 11 Science',
  ].map((name) => ({ name }));
  expect(orderedClasses(classes).map((c) => c.name)).toEqual([
    'Nursery',
    'LKG',
    'UKG',
    'Class 1',
    '2nd',
    'Grade 10',
    'Class 11 Science',
    'Class 12',
  ]);
  expect(classes[0].name).toBe('Class 12');
});

it('orders sections naturally by number or letter, and by class order when classes are provided', () => {
  const classes = [
    { id: 'c10', name: 'Class 10' },
    { id: 'c2', name: 'Class 2' },
    { id: 'c1', name: 'Class 1' },
  ];
  const sections = [
    { id: '1', classId: 'c10', name: '10' },
    { id: '2', classId: 'c2', name: 'B' },
    { id: '3', classId: 'c2', name: 'A' },
    { id: '4', classId: 'c10', name: '2' },
    { id: '5', classId: 'c1', name: 'Section 1' },
  ];
  expect(orderedSections(sections, classes).map((s) => `${s.classId}:${s.name}`)).toEqual([
    'c1:Section 1',
    'c2:A',
    'c2:B',
    'c10:2',
    'c10:10',
  ]);
});
