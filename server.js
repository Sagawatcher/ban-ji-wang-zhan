const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
// 托管静态网页
app.use(express.static(path.join(__dirname, 'public')));

// 测试接口
app.get('/api/hello', (req, res) => {
  res.json({msg: "后端跑起来啦！"});
});

// 启动服务
app.listen(PORT, () => {
  console.log(`服务启动，访问：http://localhost:${PORT}`);
});
