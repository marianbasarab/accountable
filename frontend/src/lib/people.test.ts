import { describe, expect, test } from 'vitest'
import { initials, personName } from './people'

describe('AU7: initials', () => {
  test('the first letters of the first and last words', () => {
    expect(initials('Sam Rivera', 'sam@accountable.test')).toBe('SR')
    expect(initials('Mary Ann de la Cruz', 'mary@accountable.test')).toBe('MC')
  })

  test('one letter for a one-word name', () => {
    expect(initials('Cher', 'cher@accountable.test')).toBe('C')
  })

  test('extra spaces and lower case make no difference', () => {
    expect(initials('  jo   chen ', 'jo@accountable.test')).toBe('JC')
  })

  test("the email's first letter when there's no name", () => {
    expect(initials(null, 'kim@accountable.test')).toBe('K')
    expect(initials('   ', 'kim@accountable.test')).toBe('K')
  })
})

describe('AU7: personName', () => {
  test('the name when there is one, with extra spaces taken out', () => {
    expect(personName('Sam Rivera', 'sam@accountable.test')).toBe('Sam Rivera')
    expect(personName('  Jo   Chen ', 'jo@accountable.test')).toBe('Jo Chen')
  })

  test("the email when there's no name", () => {
    expect(personName(null, 'kim@accountable.test')).toBe('kim@accountable.test')
    expect(personName('', 'kim@accountable.test')).toBe('kim@accountable.test')
  })
})
