const fs = require('fs');
const path = require('path');

const imgPath = path.join(__dirname, 'public', 'logo-cacao.png');
const outPath = path.join(__dirname, 'src', 'utils', 'logoBase64.js');

try {
    const bitmap = fs.readFileSync(imgPath);
    const base64Str = Buffer.from(bitmap).toString('base64');
    const content = `export const logoBase64 = 'data:image/png;base64,${base64Str}';\n`;
    
    // Ensure utils dir exists
    const utilsDir = path.dirname(outPath);
    if (!fs.existsSync(utilsDir)) {
        fs.mkdirSync(utilsDir, { recursive: true });
    }
    
    fs.writeFileSync(outPath, content);
    console.log("Logo convertido y guardado en", outPath);
} catch(e) {
    console.error(e);
}
