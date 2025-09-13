import express from 'express';
import cors from 'cors';
import admin from 'firebase-admin';
import { OpenAI } from 'openai';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// Configurar __dirname para ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configurar variables de entorno
dotenv.config();

// Inicializar la aplicación Express
const app = express();
const PORT = process.env.PORT || 3000;

// Configurar CORS correctamente
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3001',
  credentials: true
}));
app.use(express.json());

// Verificar variables de entorno esenciales
if (!process.env.OPENAI_API_KEY) {
  console.error('❌ OPENAI_API_KEY no está configurada en las variables de entorno');
  process.exit(1);
}

// Inicializar Firebase
const serviceAccountPath = path.join(__dirname, 'config', 'serviceAccountKey.json');

// Verificar si el archivo existe
if (!existsSync(serviceAccountPath)) {
  console.error('❌ No se encuentra serviceAccountKey.json en la ruta:', serviceAccountPath);
  console.log('📁 Directorio actual:', __dirname);
  process.exit(1);
}

try {
  const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, 'utf8'));
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
} catch (error) {
  console.error('❌ Error al inicializar Firebase:', error.message);
  process.exit(1);
}

// Inicializar Firestore
const db = admin.firestore();

// Inicializar OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Función para buscar hoteles por categoría
async function searchHotels(category = null) {
  try {
    let hotelsRef;
    
    if (category) {
      // Buscar por categoría específica
      hotelsRef = db.collection('categories').doc(category);
      const doc = await hotelsRef.get();
      
      if (doc.exists) {
        return [doc.data()];
      }
      return [];
    } else {
      // Obtener todas las categorías
      const snapshot = await db.collection('categories').get();
      const categories = [];
      
      snapshot.forEach(doc => {
        if (doc.id !== 'search_link') { // Excluir el search_link
          categories.push({
            id: doc.id,
            ...doc.data()
          });
        }
      });
      
      return categories;
    }
  } catch (error) {
    console.error('Error buscando hoteles:', error);
    return [];
  }
}

// Función mejorada para buscar en Firestore
async function searchInFirestore(query) {
  try {
    const searchTerms = query.toLowerCase().split(' ').filter(term => term.length > 2);
    
    // Primero buscar en hoteles
    const hotelCategories = ['glampings', 'eco_hoteles', 'hoteles_boutique', 'cabanas', 'fincas', 'hoteles'];
    const hotelMatches = [];
    
    for (const category of hotelCategories) {
      const hotels = await searchHotels(category);
      
      for (const hotelData of hotels) {
        if (hotelData.hotels && Array.isArray(hotelData.hotels)) {
          for (const hotel of hotelData.hotels) {
            const hotelText = `${hotel.name} ${category}`.toLowerCase();
            let relevance = 0;
            
            for (const term of searchTerms) {
              if (hotelText.includes(term)) {
                relevance += 1;
              }
            }
            
            if (relevance > 0) {
              hotelMatches.push({
                ...hotel,
                category: hotelData.name,
                type: 'hotel',
                relevance
              });
            }
          }
        }
      }
    }
    
    // Buscar en otras colecciones
    const collections = ['alojamientos', 'actividades', 'gastronomia', 'informacion_util', 'preguntas_frecuentes', 'eventos', 'transportes'];
    let otherResults = [];

    for (const collection of collections) {
      try {
        const snapshot = await db.collection(collection).get();
        
        snapshot.forEach(doc => {
          const data = doc.data();
          let relevance = 0;
          let matchedFields = [];

          const textToSearch = `${data.titulo || ''} ${data.contenido || ''} ${data.categoria || ''}`.toLowerCase();
          
          for (const term of searchTerms) {
            if (textToSearch.includes(term)) {
              relevance += 1;
              matchedFields.push(term);
            }
          }

          if (data.titulo) {
            for (const term of searchTerms) {
              if (data.titulo.toLowerCase().includes(term)) {
                relevance += 3;
              }
            }
          }

          if (data.categoria) {
            for (const term of searchTerms) {
              if (data.categoria.toLowerCase().includes(term)) {
                relevance += 2;
              }
            }
          }

          if (relevance > 0) {
            otherResults.push({
              ...data,
              id: doc.id,
              collection,
              relevance,
              matchedFields,
              type: 'other'
            });
          }
        });
      } catch (error) {
        console.error(`Error buscando en colección ${collection}:`, error);
      }
    }

    // Combinar y ordenar resultados
    const allResults = [...hotelMatches, ...otherResults];
    allResults.sort((a, b) => b.relevance - a.relevance);
    
    if (allResults.length === 0) {
      return "No se encontró información específica sobre esta consulta en la base de datos.";
    }
    
    return JSON.stringify(allResults.slice(0, 7));
  } catch (error) {
    console.error('Error en searchInFirestore:', error);
    return "Error al buscar en la base de datos.";
  }
}

// Ruta principal de salud
app.get('/', (req, res) => {
  res.json({ 
    message: 'Backend del chatbot para Explorando La Vega',
    status: 'activo',
    version: '1.0.0'
  });
});

// Ruta para obtener todas las categorías de hoteles
app.get('/api/hotels', async (req, res) => {
  try {
    const hotels = await searchHotels();
    res.json({ 
      success: true,
      data: hotels
    });
  } catch (error) {
    console.error('Error obteniendo hoteles:', error);
    res.status(500).json({ 
      error: 'Error al obtener información de hoteles' 
    });
  }
});

// Ruta para obtener hoteles por categoría específica
app.get('/api/hotels/:category', async (req, res) => {
  try {
    const { category } = req.params;
    const hotels = await searchHotels(category);
    res.json({ 
      success: true,
      data: hotels
    });
  } catch (error) {
    console.error('Error obteniendo hoteles:', error);
    res.status(500).json({ 
      error: 'Error al obtener información de hoteles' 
    });
  }
});

// Ruta para el chat (CORREGIDA - versión única y completa)
app.post('/api/chat', async (req, res) => {
  try {
    const { message } = req.body;
    
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ 
        error: 'El campo "message" es requerido y debe ser una cadena de texto.' 
      });
    }

    console.log('Recibida pregunta:', message);

    // Buscar información relevante en Firestore
    const context = await searchInFirestore(message);
    console.log('Contexto encontrado:', context);

    // Extraer información estructurada de hoteles del contexto
    let structuredHotels = [];
    try {
      const contextData = JSON.parse(context);
      if (Array.isArray(contextData)) {
        structuredHotels = contextData
          .filter(item => item.type === 'hotel')
          .map(hotel => ({
            name: hotel.name,
            affiliate_url: hotel.affiliate_url,
            category: hotel.category,
            type: hotel.type
          }));
      }
    } catch (error) {
      console.log('No se pudo extraer información estructurada del contexto');
    }

    // Crear la solicitud a OpenAI
    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: `Eres un asistente turístico especializado en La Vega, Cundinamarca. 
                   Utiliza la siguiente información actualizada para responder las preguntas de los usuarios.
                   Si la información no está en el contexto, puedes responder con información general pero 
                   siempre intenta use el contexto primero. Sé amable, útil y proporciona información práctica.
                   
                   INFORMACIÓN SOBRE HOTELES:
                   - Tenemos hoteles organizados por categorías: glampings, eco_hoteles, hoteles_boutique, cabañas, fincas y hoteles tradicionales.
                   - Cada hotel tiene un nombre y un enlace de afiliado para reservas.
                   
                   Contexto: ${context}`
        },
        {
          role: "user",
          content: message
        }
      ],
      max_tokens: 500,
      temperature: 0.7
    });

    const botResponse = response.choices[0].message.content;
    
    console.log('Respuesta generada:', botResponse);
    
    // Enviar respuesta con estructura mejorada
    res.json({ 
      response: botResponse,
      hotels: structuredHotels, // Información estructurada de hoteles
      success: true
    });
    
  } catch (error) {
    console.error('Error en /api/chat:', error);
    
    // Verificar si es un error de autenticación de OpenAI
    if (error.status === 401) {
      return res.status(500).json({ 
        error: 'Error de autenticación con OpenAI. Verifica la API KEY.',
      });
    }
    
    res.status(500).json({ 
      error: 'Error interno del servidor al procesar la solicitud.',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Ruta para obtener información directa de Firestore
app.get('/api/info/:collection', async (req, res) => {
  try {
    const { collection } = req.params;
    
    // Verificar que la colección existe
    const collections = await db.listCollections();
    const collectionNames = collections.map(col => col.id);
    
    if (!collectionNames.includes(collection)) {
      return res.status(404).json({ 
        error: `La colección ${collection} no existe.`,
        availableCollections: collectionNames
      });
    }
    
    const snapshot = await db.collection(collection).get();
    const data = [];
    
    snapshot.forEach(doc => {
      data.push({ id: doc.id, ...doc.data() });
    });
    
    res.json({ 
      success: true,
      data 
    });
  } catch (error) {
    console.error('Error obteniendo información:', error);
    res.status(500).json({ 
      error: 'Error al obtener información',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Manejar rutas no encontradas
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Ruta no encontrada',
    message: 'Consulta la documentación de la API para ver las rutas disponibles.'
  });
});

// Manejo de errores global
app.use((error, req, res, next) => {
  console.error('Error global:', error);
  res.status(500).json({ 
    error: 'Error interno del servidor',
    details: process.env.NODE_ENV === 'development' ? error.message : undefined
  });
});

// Iniciar el servidor
app.listen(PORT, () => {
  console.log(`✅ Servidor del chatbot ejecutándose en http://localhost:${PORT}`);
  console.log('📝 Modo:', process.env.NODE_ENV || 'development');
  console.log('🔑 OpenAI API Key configurada:', process.env.OPENAI_API_KEY ? 'Sí' : 'No');
  console.log('🔥 Firebase configurado: Sí');
  console.log('🏨 Datos de hoteles disponibles: Sí');
  console.log('🌐 CORS habilitado para:', process.env.FRONTEND_URL || 'http://localhost:3001');
});