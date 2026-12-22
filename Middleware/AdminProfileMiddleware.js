const jwt = require('jsonwebtoken')
const jwt_Sign = process.env.SECRET_SIGN
const AdminProfileMiddleware = async (req, res, next) => {
    const token = req.header('auth-token')
    // console.log(token)
    if (!token) {
        return res.status(401).json({ error: "Incorrect information" })
    }
    try {
        const datas = jwt.verify(token, jwt_Sign);
        // console.log(datas.admin.id)
        req.user = datas.admin.id
        // console.log(req.user,'hii')
        next();
    } catch (error) {
        console.log(error.message)
        return res.status(401).json({ error: "Incorrects" })
    }
}
module.exports = AdminProfileMiddleware