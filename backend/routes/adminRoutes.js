
    const express = require("express");
    const { verifyToken, authorizeRoles } = require("../middleware/authMiddleware");

    const router = express.Router();

    router.get(
        "/dashboard",
        verifyToken,
        authorizeRoles("admin"),
        (req, res) => {
            res.status(200).json({
                message: "Welcome Admin!",
                user: req.user
            });
        }
    );

    module.exports = router;
