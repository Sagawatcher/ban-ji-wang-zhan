const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// 打开sqlite数据库
const db = new sqlite3.Database("./class.db");

// 建表，程序启动执行一次
db.serialize(() => {
  db.run(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  sid TEXT UNIQUE NOT NULL,
  pwd_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  count INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sid TEXT,
  name TEXT,
  content TEXT,
  create_time DATETIME DEFAULT CURRENT_TIMESTAMP
);
  `);
});

// 登录
app.post("/api/login", async (req, res) => {
  const { name, sid, pwd } = req.body;
  db.get("SELECT * FROM users WHERE name = ? AND sid = ?", [name, sid], async (err, user) => {
    if (err) {
      console.error(err);
      return res.json({ ok: false, msg: "服务器异常" });
    }
    if (!user) {
      return res.json({ ok: false, msg: "姓名或学号不存在" });
    }
    const match = await bcrypt.compare(pwd, user.pwd_hash);
    if (!match) {
      return res.json({ ok: false, msg: "密码错误" });
    }
    res.json({
      ok: true,
      user: {
        id: user.id,
        name: user.name,
        sid: user.sid,
        role: user.role,
        count: user.count
      }
    });
  });
});

// 获取名单
app.get("/api/user-list", (req, res) => {
  const loginSid = req.query.sid;
  db.all("SELECT name, sid, role, count FROM users", [], (err, rows) => {
    if (err) {
      console.error(err);
      return res.json({ ok: false, msg: "获取名单失败" });
    }
    const list = rows.map(u => ({
      name: u.name,
      sid: u.sid === loginSid ? u.sid : "••••••",
      role: u.role,
      count: u.count
    }));
    res.json({ ok: true, list });
  });
});

// 修改密码
app.post("/api/change-pwd", async (req, res) => {
  const { name, sid, oldPwd, newPwd } = req.body;
  if (newPwd.length < 6) {
    return res.json({ ok: false, msg: "新密码不少于6位" });
  }
  db.get("SELECT * FROM users WHERE name = ? AND sid = ?", [name, sid], async (err, user) => {
    if (err) {
      console.error(err);
      return res.json({ ok: false, msg: "修改失败" });
    }
    if (!user) {
      return res.json({ ok: false, msg: "信息不匹配" });
    }
    const ok = await bcrypt.compare(oldPwd, user.pwd_hash);
    if (!ok) {
      return res.json({ ok: false, msg: "原密码错误" });
    }
    const newHash = await bcrypt.hash(newPwd, 10);
    db.run("UPDATE users SET pwd_hash = ? WHERE sid = ?", [newHash, sid], (err2) => {
      if (err2) {
        console.error(err2);
        return res.json({ ok: false, msg: "修改失败" });
      }
      res.json({ ok: true, msg: "修改成功" });
    });
  });
});

// 提交意见
app.post("/api/suggest", (req, res) => {
  const { sid, name, content } = req.body;
  if (!content.trim()) {
    return res.json({ ok: false, msg: "内容不能为空" });
  }
  db.run(`INSERT INTO suggestions (sid, name, content, create_time) VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
    [sid, name, content],
    (err) => {
      if (err) {
        console.error(err);
        return res.json({ ok: false, msg: "提交失败" });
      }
      res.json({ ok: true, msg: "提交成功" });
    });
});

// 获取意见
app.get("/api/suggest-list", (req, res) => {
  db.all("SELECT name, content, create_time FROM suggestions ORDER BY create_time DESC", [], (err, list) => {
    if (err) {
      console.error(err);
      return res.json({ ok: false, msg: "读取意见失败" });
    }
    res.json({ ok: true, list });
  });
});

// 监听 0.0.0.0，适配云托管容器
app.listen(port, "0.0.0.0", () => {
  console.log(`服务运行，端口：${port}`);
});
