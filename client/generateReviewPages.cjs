const fs = require('fs');
const path = require('path');

const reviewsDir = path.join(__dirname, 'public', 'reviews');
const outputDir = path.join(__dirname, 'src', 'pages', 'reviews');
fs.mkdirSync(outputDir, { recursive: true });

// Template JSX wrapper
const createJSX = (id, title) => `\
import React from 'react';
import FullReview from '../../FullReview';
import { Helmet } from 'react-helmet-async';

const ${camelCase(id)} = () => (
  <>
    <Helmet>
      <title>${title} | The Buying Times</title>
      <meta name="description" content="${title} full review and pros/cons." />
    </Helmet>
    <FullReview id="${id}" />
  </>
);

export default ${camelCase(id)};
`;

// Utility to make valid component names
function camelCase(str) {
  return str
    .replace(/[^a-zA-Z0-9]/g, ' ')
    .replace(/\s(.)/g, (_, c) => c.toUpperCase())
    .replace(/\s/g, '')
    .replace(/^./, (c) => c.toUpperCase());
}

// Read each review JSON and generate JSX
fs.readdirSync(reviewsDir).forEach((filename) => {
  if (!filename.endsWith('.json')) return;
  const jsonPath = path.join(reviewsDir, filename);
  const review = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

  const id = review.id;
  const title = review.title || 'Untitled Review';
  const jsxContent = createJSX(id, title);

  const jsxFilePath = path.join(outputDir, `${id}.jsx`);
  fs.writeFileSync(jsxFilePath, jsxContent, 'utf-8');
  console.log(`✅ Created: ${id}.jsx`);
});

console.log('\n🎉 All review JSX pages generated!');