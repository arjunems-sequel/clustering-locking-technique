// migrations/20250915_create_products_and_orders.js

exports.up = async function (knex) {
  // sale_products table
  await knex.schema.createTable("sale_products", (table) => {
    table.increments("id").primary();
    table.string("name").notNullable();
    table.integer("stock").notNullable().defaultTo(0); // available quantity
    table.decimal("price", 10, 2).notNullable().defaultTo(0.0);
    table.timestamp("created_at").defaultTo(knex.fn.now());
    table.timestamp("updated_at").defaultTo(knex.fn.now());
  });

  // sale_orders table
  await knex.schema.createTable("sale_orders", (table) => {
    table.increments("id").primary();
    table.integer("product_id").notNullable().references("id").inTable("sale_products").onDelete("CASCADE");
    table.integer("user_id").notNullable();
    table.integer("quantity").notNullable().defaultTo(1);
    table.decimal("total_price", 10, 2).notNullable().defaultTo(0.0);
    table.timestamp("created_at").defaultTo(knex.fn.now());
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists("sale_orders");
  await knex.schema.dropTableIfExists("sale_products");
};