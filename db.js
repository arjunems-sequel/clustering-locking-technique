// db.js
const Knex = require("knex");

const knex = Knex({
  client: "pg",
  connection: {
    host: process.env.PG_HOST || "127.0.0.1",
    user: process.env.PG_USER || "postgres",
    password: process.env.PG_PASSWORD || "postgrespass",
    database: process.env.PG_DB || "auth_db",
  },
  pool: { min: 0, max: 10 },
});

module.exports = knex;