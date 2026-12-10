// Local development server. On Vercel, api/index.ts is used instead.
import { app } from './app';

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
