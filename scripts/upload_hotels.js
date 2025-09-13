import { readFileSync } from "fs";
import admin from "firebase-admin";
import path from "path";
import { fileURLToPath } from "url";

// Para que __dirname funcione en ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ruta al JSON
const jsonPath = path.join(__dirname, "../hotels.json");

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

async function uploadHotels() {
  try {
    const rawData = readFileSync(jsonPath, "utf8");
    const hotelsData = JSON.parse(rawData);

    // Subir las categorías de hoteles
    const categories = hotelsData.categories;
    const categoryKeys = Object.keys(categories);

    for (const categoryKey of categoryKeys) {
      const hotels = categories[categoryKey];
      const categoryRef = db.collection("categories").doc(categoryKey);

      await categoryRef.set({
        name: categoryKey.replace(/_/g, " "), // Reemplazar todos los underscores
        hotels: hotels,
      });

      console.log(`✅ Subida la categoría: ${categoryKey} (${hotels.length} hoteles)`);
    }

    // Subir el search_link como un documento separado
    if (hotelsData.search_link) {
      const searchLinkRef = db.collection("categories").doc("search_link");
      await searchLinkRef.set(hotelsData.search_link);
      console.log("✅ Subido el search_link");
    }

    console.log("🎉 Todos los datos se subieron correctamente a Firestore.");
    process.exit(0);
  } catch (error) {
    console.error("❌ Error subiendo hoteles:", error);
    process.exit(1);
  }
}

uploadHotels();