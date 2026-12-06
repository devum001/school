import { expect, it } from 'vitest';
import {
  loadClassFilter,
  returnBackLabel,
  safeReturnPath,
  saveClassFilter,
} from './filterPersistence';

it('persists and retrieves class and section selections per scope, school, and year', () => {
  saveClassFilter('students', 'school-1', 'year-1', {
    classId: 'c5',
    sectionId: 's2',
    search: 'aarav',
  });
  expect(loadClassFilter('students', 'school-1', 'year-1')).toEqual({
    classId: 'c5',
    sectionId: 's2',
    search: 'aarav',
  });
  expect(loadClassFilter('finance', 'school-1', 'year-1')).toBeNull();

  // Explicit "All classes" (empty string) overrides prior selection
  saveClassFilter('students', 'school-1', 'year-1', { classId: '', sectionId: '' });
  expect(loadClassFilter('students', 'school-1', 'year-1')).toEqual({
    classId: '',
    sectionId: '',
  });
});

it('validates safe return paths and chooses contextual back labels', () => {
  expect(safeReturnPath('/students?classId=c5&studentSection=s2')).toBe(
    '/students?classId=c5&studentSection=s2',
  );
  expect(safeReturnPath('/fees?tab=Student+Fees&classId=c1')).toBe(
    '/fees?tab=Student+Fees&classId=c1',
  );
  expect(safeReturnPath('https://evil.example/students')).toBeNull();
  expect(safeReturnPath('//evil.example/students')).toBeNull();
  expect(safeReturnPath('/unknown-route')).toBeNull();

  expect(returnBackLabel('/fees?tab=Student+Fees')).toBe('Back to student fees');
  expect(returnBackLabel('/attendance?class=c1')).toBe('Back to attendance');
  expect(returnBackLabel('/students?classId=c1')).toBe('Student directory');
});
