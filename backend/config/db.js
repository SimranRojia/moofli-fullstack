const mongoose = require("mongoose");

const RETRY_DELAY_MS = 10000;

// Connect to MongoDB without killing the process on failure.
// Exiting here made Render restart the instance before it could open its
// port, so the whole service went down with "No open ports detected".
// Instead we log the error and keep retrying in the background.
const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    console.error("❌ MONGO_URI is not set. Add it in your hosting provider's environment variables.");
    return;
  }

  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log("✅ MongoDB Connected");
  } catch (err) {
    console.error("❌ MongoDB Connection Failed:", err.message);
    if (err.message.includes("querySrv")) {
      console.error(
        "   The cluster hostname in MONGO_URI could not be resolved. Check that the Atlas cluster exists and is not paused, and that MONGO_URI is copied exactly from Atlas > Connect."
      );
    }
    console.log(`⏳ Retrying MongoDB connection in ${RETRY_DELAY_MS / 1000}s...`);
    setTimeout(connectDB, RETRY_DELAY_MS);
  }
};

module.exports = connectDB;
