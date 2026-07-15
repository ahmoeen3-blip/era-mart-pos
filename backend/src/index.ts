import "dotenv/config";
import app from "./app";

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`ERA MART POS backend running on http://localhost:${PORT}`);
});
