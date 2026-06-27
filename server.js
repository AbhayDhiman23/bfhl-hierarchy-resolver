const express = require("express");
const cors = require("cors");
const path = require("path");
const { processData } = require("./logic.js");

const app = express();

app.use(cors()); // evaluator calls from a different origin — must be open
app.use(express.json());
app.use(express.static(path.join(__dirname, "public"))); // serves the frontend

// ====== IDENTITY FIELDS ======
const USER_ID = "abhay_25072005";
const EMAIL_ID = "abhay0345.be23@chitkara.edu.in";
const COLLEGE_ROLL_NUMBER = "2310990345";
// ===============================

app.post("/bfhl", (req, res) => {
  try {
    const { data } = req.body;

    if (!Array.isArray(data)) {
      return res.status(400).json({ error: "`data` must be an array of strings" });
    }

    const result = processData(data);

    return res.status(200).json({
      user_id: USER_ID,
      email_id: EMAIL_ID,
      college_roll_number: COLLEGE_ROLL_NUMBER,
      hierarchies: result.hierarchies,
      invalid_entries: result.invalid_entries,
      duplicate_edges: result.duplicate_edges,
      summary: result.summary,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

// Simple health check
app.get("/", (req, res) => {
  res.send("BFHL API is running. POST to /bfhl");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});