const { Sequelize, DataTypes } = require('sequelize');

async function connectOrm(config, demo) {
  const sequelize = new Sequelize(config.database, config.user, config.password, {
    dialect: 'mysql', host: config.host, port: config.port, logging: false, define: { timestamps: false },
    dialectOptions: { connectTimeout: config.connectTimeout, charset: config.charset },
  });
  const pk = () => ({ type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true });
  const text = length => ({ type: DataTypes.STRING(length), allowNull: false });
  const User = sequelize.define('User', {
    id: pk(), name: text(100), email: { ...text(254), unique: true, validate: { isEmail: true } },
  }, { tableName: 'orm_users' });
  const Profile = sequelize.define('Profile', {
    id: pk(), bio: text(500), user_id: { type: DataTypes.INTEGER.UNSIGNED, unique: true, allowNull: false },
  }, { tableName: 'orm_profiles' });
  const Course = sequelize.define('Course', {
    id: pk(),
    slug: { ...text(100), unique: true, validate: { is: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ } },
    title: { ...text(150), validate: { len: [3, 150] } },
  }, { tableName: 'orm_courses' });
  const Lesson = sequelize.define('Lesson', {
    id: pk(), title: text(150), course_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  }, { tableName: 'orm_lessons', indexes: [{ unique: true, fields: ['course_id', 'title'] }] });
  const Enrollment = sequelize.define('Enrollment', {}, { tableName: 'orm_enrollments' });

  User.hasOne(Profile, { as: 'profile', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Profile.belongsTo(User, { as: 'user', foreignKey: 'user_id' });
  Course.hasMany(Lesson, { as: 'lessons', foreignKey: 'course_id', onDelete: 'CASCADE' });
  Lesson.belongsTo(Course, { as: 'course', foreignKey: 'course_id' });
  User.belongsToMany(Course, { as: 'courses', through: Enrollment, foreignKey: 'user_id', otherKey: 'course_id' });
  Course.belongsToMany(User, { as: 'students', through: Enrollment, foreignKey: 'course_id', otherKey: 'user_id' });

  try {
    await sequelize.authenticate();
    await sequelize.sync();
    if (demo) {
      await sequelize.transaction(async transaction => {
        async function record(model, where, defaults) {
          const [row] = await model.findOrCreate({ where, defaults, transaction });
          return row;
        }
        const ali = await record(User, { email: 'ali@orm.example' }, { name: 'Әли' });
        const arai = await record(User, { email: 'arai@orm.example' }, { name: 'Арай' });
        await record(Profile, { user_id: ali.id }, { bio: 'Express пен SQL үйреніп жүрмін.' });
        await record(Profile, { user_id: arai.id }, { bio: 'Веб бағдарламалауға қызығамын.' });
        const api = await record(Course, { slug: 'orm-rest' }, { title: 'REST API негіздері' });
        const sql = await record(Course, { slug: 'orm-sql' }, { title: 'SQL негіздері' });
        await record(Lesson, { course_id: api.id, title: 'HTTP әдістері' });
        await record(Lesson, { course_id: api.id, title: 'Express маршруттары' });
        await record(Lesson, { course_id: sql.id, title: 'JOIN сұраныстары' });
        for (const [user_id, course_id] of [[ali.id, api.id], [ali.id, sql.id], [arai.id, api.id]]) {
          await record(Enrollment, { user_id, course_id });
        }
      });
    }
    return {
      close: () => sequelize.close(),
      associations: async () => ({
        users: await User.findAll({
          include: [{ association: 'profile' }, { association: 'courses', through: { attributes: [] } }],
          order: [['id', 'ASC']],
        }),
        courses: await Course.findAll({
          include: [{ association: 'lessons' }, { association: 'students', through: { attributes: [] } }],
          order: [['id', 'ASC']],
        }),
      }),
      courses: {
        list: () => Course.findAll({ order: [['id', 'DESC']], limit: 100 }),
        get: id => Course.findByPk(id),
        add: data => Course.create(data),
        async update(id, data) {
          const row = await Course.findByPk(id);
          return row ? row.update(data) : null;
        },
        remove: async id => (await Course.destroy({ where: { id } })) > 0,
      },
    };
  } catch (error) {
    await sequelize.close();
    throw error;
  }
}

module.exports = { connectOrm };
