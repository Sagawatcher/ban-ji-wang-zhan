const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const sqlite3 = require("better-sqlite3");
const path = require("path");

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const db = sqlite3("./class.db");

db.exec(`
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

// 登录
app.post("/api/login", async (req, res) => {
  const { name, sid, pwd } = req.body;
  try {
    const user = db.prepare("SELECT * FROM users WHERE name = ? AND sid = ?").get(name, sid);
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
  } catch (err) {
    console.error(err);
    res.json({ ok: false, msg: "服务器异常" });
  }
});

// 获取名单
app.get("/api/user-list", async (req, res) => {
  const loginSid = req.query.sid;
  try {
    const rows = db.prepare("SELECT name, sid, role, count FROM users").all();
    const list = rows.map(u => ({
      name: u.name,
      sid: u.sid === loginSid ? u.sid : "••••••",
      role: u.role,
      count: u.count
    }));
    res.json({ ok: true, list });
  } catch (err) {
    console.error(err);
    res.json({ ok: false, msg: "获取名单失败" });
  }
});

// 修改密码
app.post("/api/change-pwd", async (req, res) => {
  const { name, sid, oldPwd, newPwd } = req.body;
  if (newPwd.length < 6) {
    return res.json({ ok: false, msg: "新密码不少于6位" });
  }
  try {
    const user = db.prepare("SELECT * FROM users WHERE name = ? AND sid = ?").get(name, sid);
    if (!user) return res.json({ ok: false, msg: "信息不匹配" });
    const ok = await bcrypt.compare(oldPwd, user.pwd_hash);
    if (!ok) return res.json({ ok: false, msg: "原密码错误" });

    const newHash = await bcrypt.hash(newPwd, 10);
    db.prepare("UPDATE users SET pwd_hash = ? WHERE sid = ?").run(newHash, sid);
    res.json({ ok: true, msg: "修改成功" });
  } catch (err) {
    console.error(err);
    res.json({ ok: false, msg: "修改失败" });
  }
});

// 提交意见
app.post("/api/suggest", async (req, res) => {
  const { sid, name, content } = req.body;
  if (!content.trim()) return res.json({ ok: false, msg: "内容不能为空" });
  try {
    db.prepare(`INSERT INTO suggestions (sid, name, content, create_time)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)`).run(sid, name, content);
    res.json({ ok: true, msg: "提交成功" });
  } catch (err) {
    console.error(err);
    res.json({ ok: false, msg: "提交失败" });
  }
});

// 获取意见（修复重复catch）
app.get("/api/suggest-list", async (req, res) => {
  try {
    const list = db.prepare("SELECT name, content, create_time FROM suggestions ORDER BY create_time DESC").all();
    res.json({ ok: true, list });
  } catch (err) {
    console.error(err);
    res.json({ ok: false, msg: "读取意见失败" });
  }
});

// 重点：监听 0.0.0.0，适配云托管容器
app.listen(port, "0.0.0.0", () => {
  console.log(`服务运行，端口：${port}`);
});
