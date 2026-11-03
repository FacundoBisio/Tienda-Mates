import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_URI || '';
if (!uri) {
  console.warn('⚠️ MONGODB_URI no está definida en las variables de entorno. Las llamadas a la DB fallarán.');
}

let clientPromise: Promise<MongoClient> | null = null;

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined | null;
}

if (uri) {
  if (process.env.NODE_ENV === 'development') {
    if (!global._mongoClientPromise) {
      global._mongoClientPromise = new MongoClient(uri).connect();
    }
    clientPromise = global._mongoClientPromise;
  } else {
    clientPromise = new MongoClient(uri).connect();
  }
}

export default clientPromise;

export async function getDb() {
  if (!clientPromise) throw new Error('MONGODB_URI no está configurada');
  return (await clientPromise).db('ffmates');
}
