const mongoose = require('mongoose')

const mongooseURI=process.env.CONNECT_TO_DATABASE_URL

const ConnectToDataBase= () => {
    mongoose.connect(mongooseURI, console.log("You have been Successfully Connected with Booking.com at MongoDB"))


}
module.exports = ConnectToDataBase;