const { MongoClient, ObjectId } = require('mongodb');
const mongoose = require('mongoose');
const { fail } = require('../errors');

const textRules = {
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 150 },
  text: { type: String, required: true, trim: true, minlength: 5, maxlength: 2000 },
};

function oid(value) {
  if (!/^[0-9a-f]{24}$/i.test(value)) fail(400, 'INVALID_ID', 'MongoDB ID 24 оналтылық таңбадан тұрады.');
  return new ObjectId(value);
}

async function ensureCollection(db, collection) {
  const validator = { $jsonSchema: {
    bsonType: 'object', required: ['title', 'text'],
    properties: {
      title: { bsonType: 'string', minLength: 3, maxLength: 150 },
      text: { bsonType: 'string', minLength: 5, maxLength: 2000 },
    },
  } };
  try {
    await db.createCollection(collection, { validator });
  } catch (error) {
    if (error.code !== 48) throw error;
  }
}

async function connectMongo(uri, database, demo) {
  if (!uri || !database) throw new Error('MONGO_URI және MONGO_DATABASE қажет.');
  const native = new MongoClient(uri, { serverSelectionTimeoutMS: 4500 });
  const odm = mongoose.createConnection(uri, { dbName: database, serverSelectionTimeoutMS: 4500, autoCreate: false });
  const close = () => Promise.allSettled([native.close(), odm.close()]);
  try {
    await Promise.all([native.connect(), odm.asPromise()]);
    const db = native.db(database);
    await ensureCollection(db, 'course_notes');
    await ensureCollection(db, 'course_reviews');
    const notes = db.collection('course_notes');
    await Promise.all([notes.createIndex({ title: 1 }), db.collection('course_reviews').createIndex({ title: 1 })]);
    const Review = odm.model('CourseReview', new mongoose.Schema(textRules, {
      collection: 'course_reviews', versionKey: false, timestamps: true,
    }));
    if (demo) {
      await notes.updateOne({ _id: new ObjectId('650000000000000000000001') }, {
        $setOnInsert: { title: 'Express курсы', text: 'Сабаққа қажетті материалды дайындау.' },
      }, { upsert: true });
      await Review.updateOne({ _id: new ObjectId('650000000000000000000002') }, {
        $setOnInsert: { title: 'Node.js курсы', text: 'HTTP мысалдары түсінікті болды.', createdAt: new Date(), updatedAt: new Date() },
      }, { upsert: true, timestamps: false, setDefaultsOnInsert: true });
    }
    return {
      ping: () => db.command({ ping: 1 }, { timeoutMS: 1800 }),
      close,
      notes: {
        list: () => notes.find().sort({ _id: -1 }).limit(100).toArray(),
        get: id => notes.findOne({ _id: oid(id) }),
        async add(data) {
          const { insertedId } = await notes.insertOne(data);
          return notes.findOne({ _id: insertedId });
        },
        update: (id, data) => notes.findOneAndUpdate({ _id: oid(id) }, { $set: data }, { returnDocument: 'after' }),
        remove: async id => (await notes.deleteOne({ _id: oid(id) })).deletedCount > 0,
      },
      reviews: {
        list: () => Review.find().sort({ _id: -1 }).limit(100).lean(),
        get: id => Review.findById(oid(id)).lean(),
        add: data => Review.create(data),
        update: (id, data) => Review.findByIdAndUpdate(oid(id), data, { new: true, runValidators: true }).lean(),
        remove: async id => (await Review.deleteOne({ _id: oid(id) })).deletedCount > 0,
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { connectMongo };
