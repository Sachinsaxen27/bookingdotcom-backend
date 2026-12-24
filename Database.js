
require("dotenv").config();
const mongoose = require('mongoose')

// const mongooseURI = process.env.CONNECT_TO_DATABASE_URL
const mongooseURI = process.env.CONNECT_TO_DATABASE_URL;

const ConnectToDataBase = async () => {
    try {

        if (!mongooseURI) {
            throw new Error("MongoDB connection URL is missing in .env");
        }

        await mongoose.connect(mongooseURI);

        console.log(
            "You have been successfully connected with Booking.com at MongoDB"
        );
    } catch (error) {
        console.error("MongoDB Connection Error:", error.message);
        process.exit(1);
    }
}
module.exports = ConnectToDataBase;