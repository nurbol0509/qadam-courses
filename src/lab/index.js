const express = require('express');
const { connectMongo } = require('./mongo');
const { connectMysql, mysqlConfig } = require('./mysql');
const { connectOrm } = require('./sequelize');
const { fail, jsonOnly } = require('../errors');
const { idNumber } = require('../service');

const labResources = {
  'native-notes': { title: ['text', 3, 150], text: ['text', 5, 2000] },
  'mongoose-reviews': { title: ['text', 3, 150], text: ['text', 5, 2000] },
  'mysql-sessions': { title: ['text', 3, 150], seats: ['int', 1, 500] },
  'sequelize-courses': { title: ['text', 3, 150], slug: ['slug'] },
};

function validate(body, fields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'VALIDATION_ERROR', 'JSON объектісі қажет.');
  const out = {};
  const errors = Object.create(null);
  for (const field of Object.keys(body)) {
    if (!Object.hasOwn(fields, field)) errors[field] = 'Белгісіз өріс.';
  }
  for (const [field, [type, min, max]] of Object.entries(fields)) {
    const raw = body[field];
    const value = typeof raw === 'string' ? raw.trim() : raw;
    if (type === 'text' && typeof value === 'string' && value.length >= min && value.length <= max ||
        type === 'int' && Number.isSafeInteger(value) && value >= min && value <= max ||
        type === 'slug' && typeof value === 'string' && value.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
      out[field] = value;
    } else {
      errors[field] = 'Өріс міндетті, пішінін немесе диапазонын тексеріңіз.';
    }
  }
  if (Object.keys(errors).length) fail(400, 'VALIDATION_ERROR', 'Енгізілген деректерді тексеріңіз.', errors);
  return out;
}

function routerFor(mongo, mysql, orm) {
  const router = express.Router();
  const stores = {
    'native-notes': mongo.notes, 'mongoose-reviews': mongo.reviews,
    'mysql-sessions': mysql.sessions, 'sequelize-courses': orm.courses,
  };
  for (const [name, store] of Object.entries(stores)) {
    const base = '/' + name;
    const item = base + '/:id';
    const id = req => name.startsWith('native') || name.startsWith('mongoose') ? req.params.id : idNumber(req.params.id);
    const exists = value => {
      if (!value) fail(404, 'NOT_FOUND', 'Жазба табылмады.');
      return value;
    };
    router.get(base, async (req, res) => res.json(await store.list()));
    router.get(item, async (req, res) => res.json(exists(await store.get(id(req)))));
    router.post(base, jsonOnly, async (req, res) => {
      const row = await store.add(validate(req.body, labResources[name]));
      res.location(`/api/lab/${name}/${row.id ?? row._id}`).status(201).json(row);
    });
    router.put(item, jsonOnly, async (req, res) => {
      res.json(exists(await store.update(id(req), validate(req.body, labResources[name]))));
    });
    router.delete(item, async (req, res) => {
      exists(await store.remove(id(req)));
      res.status(204).end();
    });
  }
  router.get('/sequelize/associations', async (req, res) => res.json(await orm.associations()));
  return router;
}

async function connectLab(env, demo) {
  const config = mysqlConfig(env);
  const services = [];
  const close = () => Promise.allSettled(services.map(service => service.close()));
  try {
    const mongo = await connectMongo(env.MONGO_URI, env.MONGO_DATABASE, demo);
    services.push(mongo);
    const mysql = await connectMysql(config, demo);
    services.push(mysql);
    const orm = await connectOrm(config, demo);
    services.push(orm);
    return {
      close,
      ping: () => Promise.all([mongo.ping(), mysql.ping()]),
      router: routerFor(mongo, mysql, orm),
    };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { connectLab, labResources };
