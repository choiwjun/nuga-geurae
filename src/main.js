// 서버를 켠다. 불러오면 바로 PORT와 HOST에서 듣는다.
import http from 'node:http';
import { createApp } from './server.js';

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';
http.createServer(createApp()).listen(port, host, () => console.log(`http://localhost:${port}`));
