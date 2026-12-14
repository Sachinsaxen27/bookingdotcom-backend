const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");

const Bus = require("./Schema/busschema"); // change path if needed
const Route = require("./Schema/routeschema"); // create this schema

mongoose.connect("mongodb://127.0.0.1:27017/mybooking");

async function seed() {
  try {

    const buses = JSON.parse(
      fs.readFileSync(path.join(__dirname, "buses.json"), "utf8")
    );

    const routes = JSON.parse(
      fs.readFileSync(path.join(__dirname, "routes.json"), "utf8")
    );

    await Bus.deleteMany({});
    await Route.deleteMany({});

    await Bus.insertMany(buses);
    console.log("✅ Buses Imported");

    await Route.insertMany(routes);
    console.log("✅ Routes Imported");

    mongoose.disconnect();

  } catch (err) {
    console.log(err);
  }
}

seed();