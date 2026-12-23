import { extractSkillsFromText, normalizeSkill, normalizeSkills } from '../src/services/skills';

describe('normalizeSkill', () => {
  it.each([
    ['reactjs', 'React'],
    ['React.js', 'React'],
    ['nodejs', 'Node.js'],
    ['RESTful APIs', 'REST APIs'],
    ['sklearn', 'Scikit-learn'],
    ['  TypeScript  ', 'TypeScript'],
  ])('maps %s to %s', (input, expected) => {
    expect(normalizeSkill(input)).toBe(expected);
  });

  it('keeps unknown skills as written', () => {
    expect(normalizeSkill('Snowflake')).toBe('Snowflake');
  });
});

describe('normalizeSkills', () => {
  it('removes duplicates and blanks, keeping first-seen order', () => {
    expect(normalizeSkills(['React', 'reactjs', '', 'Python', 'python', '  '])).toEqual(['React', 'Python']);
  });
});

describe('extractSkillsFromText', () => {
  it('finds skills in a realistic job description', () => {
    const text =
      'We need Java/TypeScript/Python, good DSA, REST APIs and JSON. Experience with MongoDB, ' +
      'Node.js and React is a plus. Unit tests with Jest; CI via GitHub Actions.';
    const skills = extractSkillsFromText(text);
    expect(skills).toEqual(
      expect.arrayContaining([
        'Java',
        'TypeScript',
        'Python',
        'Data Structures and Algorithms',
        'REST APIs',
        'JSON',
        'MongoDB',
        'Node.js',
        'React',
        'Unit Testing',
        'CI/CD',
      ]),
    );
  });

  it('does not confuse Java with JavaScript', () => {
    expect(extractSkillsFromText('Strong JavaScript skills')).not.toContain('Java');
  });

  it('ignores everyday words that are also skill names', () => {
    const skills = extractSkillsFromText('Express your ideas clearly. Rest of the team will go to Spring offsite.');
    expect(skills).toEqual([]);
  });

  it('matches symbols like C++ and C#', () => {
    expect(extractSkillsFromText('Languages: C++, C#')).toEqual(['C++', 'C#']);
  });
});
