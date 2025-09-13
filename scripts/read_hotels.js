import { readFileSync } from "fs";
import admin from "firebase-admin";
import path from "path";
import { fileURLToPath } from "url";

// Para que __dirname funcione en ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Inicializar Firebase Admin SDK
const serviceAccount = JSON.parse(
  readFileSync(path.join(__dirname, "../config/serviceAccountKey.json"), "utf8")
);

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

async function readHotels() {
  try {
    // Obtener TODOS los documentos de la colección "categories"
    const categoriesRef = db.collection("categories");
    const snapshot = await categoriesRef.get();

    if (snapshot.empty) {
      console.log("❌ No se encontraron documentos en 'categories'");
      return;
    }

    console.log("📂 Categorías de hospedajes encontradas:");

    // Buscar el documento "search_link" por separado
    let searchLinkDoc = null;
    const categories = [];

    snapshot.forEach(doc => {
      if (doc.id === "search_link") {
        searchLinkDoc = doc;
      } else {
        categories.push(doc);
      }
    });

    // Mostrar cada categoría
    for (const categoryDoc of categories) {
      const categoryData = categoryDoc.data();
      
      // Verificar que la categoría tenga la estructura esperada
      if (!categoryData.hotels || !Array.isArray(categoryData.hotels)) {
        console.log(`⚠️  Documento ${categoryDoc.id} no tiene la estructura esperada`);
        continue; // Saltar este documento
      }
      
      console.log(`\n📌 ${categoryData.name.toUpperCase()} (${categoryData.hotels.length} hospedajes)`);
      
      categoryData.hotels.forEach((h, i) => {
        console.log(`   ${i + 1}. ${h.name} → ${h.affiliate_url}`);
      });
    }

    // Mostrar el search_link si existe
    if (searchLinkDoc) {
      const searchData = searchLinkDoc.data();
      console.log(
        `\n🔗 Enlace general: ${searchData.description} → ${searchData.affiliate_url}`
      );
    } else {
      console.log("⚠️ No se encontró el documento 'search_link'");
    }
  } catch (error) {
    console.error("❌ Error leyendo Firestore:", error);
  }
}

readHotels();