import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function validateJSON() {
  try {
    const jsonPath = path.join(__dirname, '../hotels.json');
    const rawData = readFileSync(jsonPath, 'utf8');
    const hotelsData = JSON.parse(rawData);
    
    console.log('✅ El archivo hotels.json tiene un formato JSON válido');
    console.log(`📊 Estructura encontrada: ${Object.keys(hotelsData).join(', ')}`);
    
    if (hotelsData.categories) {
      const categories = Object.keys(hotelsData.categories);
      console.log(`🏨 Categorías encontradas: ${categories.join(', ')}`);
      
      categories.forEach(category => {
        console.log(`   ${category}: ${hotelsData.categories[category].length} hoteles`);
      });
    }
    
    if (hotelsData.search_link) {
      console.log(`🔗 Search link: ${hotelsData.search_link.affiliate_url}`);
    }
    
  } catch (error) {
    console.error('❌ Error validando JSON:', error.message);
  }
}

validateJSON();