const fs = require('fs');
const path = require('path');

// Path to the original reviews.json file
const sourcePath = path.join(__dirname, 'reviews.json');

// Folder to save individual review files
const outputDir = path.join(__dirname, 'public', 'reviews');

// Ensure output folder exists
fs.mkdirSync(outputDir, { recursive: true });

// Load the main reviews.json file
const reviews = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));

reviews.forEach((review) => {
  const fileName = `${review.id}.json`;
  const filePath = path.join(outputDir, fileName);
  fs.writeFileSync(filePath, JSON.stringify(review, null, 2), 'utf-8');
  console.log(`✅ Saved: ${fileName}`);
});

console.log(`\n🎉 Done! ${reviews.length} review files written to /public/reviews`);