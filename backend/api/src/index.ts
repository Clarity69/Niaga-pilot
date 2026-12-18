import { createApp } from './app.js';
import { config } from './config.js';

createApp().listen(config.PORT, () => {
  console.log(`API berjalan di http://localhost:${config.PORT}`);
});
