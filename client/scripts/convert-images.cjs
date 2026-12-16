const fs = require('fs');
const path = require('path');
const { Jimp } = require('jimp');

const reviewsDir = path.resolve(__dirname, '../public/images/reviews');

function getAllPngFiles(dirPath) {
  const results = [];

  const subdirs = fs.readdirSync(dirPath);
  for (const folder of subdirs) {
    const folderPath = path.join(dirPath, folder);
    if (fs.statSync(folderPath).isDirectory()) {
      const files = fs.readdirSync(folderPath);
      for (const file of files) {
        if (file.toLowerCase().endsWith('.png')) {
          results.push({
            inputPath: path.join(folderPath, file),
            outputPath: path.join(folderPath, file.replace(/\.png$/i, '.jpg'))
          });
        }
      }
    }
  }

  return results;
}

async function convertImages() {
  const files = getAllPngFiles(reviewsDir);

  if (files.length === 0) {
    console.log('✅ No PNG images found to convert.');
    return;
  }

  for (const { inputPath, outputPath } of files) {
    try {
      const image = await Jimp.read(inputPath);
      await image.write(outputPath, { quality: 80 });
      fs.unlinkSync(inputPath);
      console.log(`✅ Converted and removed: ${path.basename(inputPath)}`);
    } catch (err) {
      console.error(`❌ Failed to convert ${inputPath}:`, err.message);
    }
  }

  console.log('\n📁 Finished converting PNG images to JPG.');
}

convertImages();