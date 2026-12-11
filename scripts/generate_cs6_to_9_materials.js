const fs = require('fs');
const path = require('path');

const subjectsMeta = {
  'maths': { name: 'Mathematics', icon: 'calculator', color: '#2563EB', bg: '#EFF6FF' },
  'basic-science': { name: 'Basic Science', icon: 'flask', color: '#059669', bg: '#ECFDF5' },
  'physics': { name: 'Physics', icon: 'magnet', color: '#0284C7', bg: '#F0F9FF' },
  'chemistry': { name: 'Chemistry', icon: 'flask', color: '#059669', bg: '#ECFDF5' },
  'biology': { name: 'Biology', icon: 'fitness', color: '#16A34A', bg: '#F0FDF4' },
  'social': { name: 'Social Science', icon: 'globe', color: '#0D9488', bg: '#F0FDFA' },
  'english': { name: 'English', icon: 'book', color: '#EA580C', bg: '#FFF7ED' },
  'malayalam': { name: 'Malayalam', icon: 'feather', color: '#DC2626', bg: '#FEF2F2' },
  'malayalam1': { name: 'Malayalam I', icon: 'feather', color: '#DC2626', bg: '#FEF2F2' },
  'malayalam2': { name: 'Malayalam II', icon: 'feather', color: '#B91C1C', bg: '#FEF2F2' },
  'hindi': { name: 'Hindi', icon: 'language', color: '#E11D48', bg: '#FFF1F2' },
  'arabic': { name: 'Arabic', icon: 'moon', color: '#4F46E5', bg: '#EEF2FF' },
  'sanskrit': { name: 'Sanskrit', icon: 'book', color: '#7C3AED', bg: '#F5F3FF' },
  'urdu': { name: 'Urdu', icon: 'language', color: '#0F766E', bg: '#F0FDFA' },
  'art-health-we': { name: 'Art, Health & WE', icon: 'fitness', color: '#D97706', bg: '#FFFBEB' },
  'general': { name: 'All Subjects (Pools)', icon: 'folder', color: '#475569', bg: '#F8FAFC' },
};

function decodeHtml(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&bull;/g, '•')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseSubjectHtml(filePath, classNum, subjectKey) {
  const html = fs.readFileSync(filePath, 'utf8');
  const sections = [];
  const sectionRegex = /<section id="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g;
  let secMatch;

  while ((secMatch = sectionRegex.exec(html)) !== null) {
    const sectionId = secMatch[1];
    const sectionContent = secMatch[2];

    const titleMatch = sectionContent.match(/<h2>([\s\S]*?)<\/h2>/);
    const sectionTitle = titleMatch ? decodeHtml(titleMatch[1].replace(/<[^>]+>/g, '')) : sectionId;

    const cards = [];
    // Split by paper-card or exam-card blocks
    const cardChunks = sectionContent.split(/<div class="(?:paper-card|exam-card)"[^>]*>/).slice(1);

    for (const chunk of cardChunks) {
      const yearMatch =
        chunk.match(/<span class="meta-pill year-pill">([\s\S]*?)<\/span>/) ||
        chunk.match(/<span class="badge badge-year">([\s\S]*?)<\/span>/);
      const year = yearMatch ? decodeHtml(yearMatch[1].replace(/<[^>]+>/g, '')) : '';

      const medMatch = chunk.match(/<span class="meta-pill med-pill">([\s\S]*?)<\/span>/);
      const medium = medMatch ? decodeHtml(medMatch[1].replace(/<[^>]+>/g, '')) : '';

      const titleM = chunk.match(/<h3 class="card-title">([\s\S]*?)<\/h3>/);
      let title = titleM ? decodeHtml(titleM[1].replace(/<[^>]+>/g, '')) : '';
      if (medium && title && !title.toLowerCase().includes(medium.toLowerCase())) {
        title = `${title} (${medium})`;
      }

      const links = [];
      const linkRegex = /<a href="(https:\/\/drive\.google\.com\/[^"]+)"[^>]*class="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
      let linkMatch;
      while ((linkMatch = linkRegex.exec(chunk)) !== null) {
        const url = linkMatch[1];
        const cls = linkMatch[2];
        const label = decodeHtml(linkMatch[3].replace(/<[^>]+>/g, ''));
        let type = 'other';
        if (cls.includes('btn-qp')) type = 'qp';
        else if (cls.includes('btn-key')) type = 'key';
        links.push({ type, label, url });
      }

      if (links.length > 0) {
        cards.push({
          id: `c${classNum}-${subjectKey}-${sectionId}-${year || 'na'}-${cards.length}`,
          year,
          title: title || `Class ${classNum} ${subjectKey} Paper`,
          sectionId,
          links,
        });
      }
    }

    if (cards.length > 0) {
      sections.push({
        id: sectionId,
        title: sectionTitle,
        cardsCount: cards.length,
        practiceSetsCount: 0,
        cards,
        practiceSets: [],
      });
    }
  }

  const meta = subjectsMeta[subjectKey] || {
    name: subjectKey.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    icon: 'book',
    color: '#0284C7',
    bg: '#F0F9FF',
  };

  return {
    subjectKey,
    subjectName: meta.name,
    icon: meta.icon,
    color: meta.color,
    bg: meta.bg,
    sections,
  };
}

for (const classNum of [6, 7, 8, 9]) {
  const dir = `c:/Users/madhu/code_test/study-materials/cs${classNum}`;
  const indexName = `kerala-state-class${classNum}.html`;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.html') && f !== indexName)
    .sort();

  const allData = {};
  let totalCardsAll = 0;
  let totalLinksAll = 0;

  for (const f of files) {
    const key = f.replace(`kerala-state-class${classNum}-`, '').replace('.html', '');
    const parsed = parseSubjectHtml(path.join(dir, f), classNum, key);
    const cardCount = parsed.sections.reduce((acc, s) => acc + s.cardsCount, 0);
    if (cardCount === 0) continue;
    allData[key] = parsed;
    totalCardsAll += cardCount;
    totalLinksAll += parsed.sections.reduce(
      (acc, s) => acc + s.cards.reduce((cAcc, c) => cAcc + c.links.length, 0),
      0
    );
  }

  const outPath = `c:/Users/madhu/eduhome/eduhome-app/constants/class${classNum}PyqData.ts`;
  const content = `/**
 * EduHome Class ${classNum} (Kerala State Board) Study Materials & Question Papers
 * Auto-compiled from Kerala State Board Class ${classNum} archive.
 */

import { PyqSubject } from './class12PyqData';

export const CLASS_${classNum}_PYQ_DATA: Record<string, PyqSubject> = ${JSON.stringify(allData)};

export const CLASS_${classNum}_SUBJECTS_LIST = Object.values(CLASS_${classNum}_PYQ_DATA).map((s) => ({
  key: s.subjectKey,
  name: s.subjectName,
  icon: s.icon,
  color: s.color,
  bg: s.bg,
  papersCount: s.sections.reduce((acc, sec) => acc + sec.cardsCount + sec.practiceSetsCount, 0),
}));
`;

  fs.writeFileSync(outPath, content, 'utf8');
  console.log(
    `Class ${classNum}: ${Object.keys(allData).length} subjects, ${totalCardsAll} papers, ${totalLinksAll} drive links -> class${classNum}PyqData.ts`
  );
}
