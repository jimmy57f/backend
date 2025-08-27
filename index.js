const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const speakeasy = require('speakeasy');
const nodemailer = require('nodemailer');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const users = [];

// Configura nodemailer
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'jimmyvasquez024@gmail.com',
    pass: 'mhtb dszz rqpm dkun' // tu contraseña real
  },
});

// Registro
app.post('/register', (req, res) => {
  const { email, password } = req.body;
  if (users.find(u => u.email === email)) {
    return res.status(400).json({ message: 'Usuario ya registrado' });
  }
  const secret = speakeasy.generateSecret({ length: 20 });
  users.push({ email, password, secret: secret.base32, otpVerified: false });
  res.json({
    message: 'Usuario registrado',
    otpauth_url: secret.otpauth_url
  });
});

// Login - envía OTP por email
app.post('/login', (req, res) => {
  const { email, password } = req.body;
  const user = users.find(u => u.email === email);
  if (!user || user.password !== password) {
    return res.status(401).json({ message: 'Usuario o contraseña incorrecta' });
  }
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  user.otp = otp;
  user.otpExpires = Date.now() + 2 * 60 * 1000; // 2 minutos
  user.otpAttempts = 0; // resetear intentos al enviar OTP nuevo

  transporter.sendMail({
    from: 'jimmyvasquez024@gmail.com',
    to: email,
    subject: 'Tu código OTP',
    text: `Tu código OTP es: ${otp}.\nEste código expirará en 2 minutos.`
  });

  res.json({ message: 'OTP enviado a tu correo (válido por 2 minutos)' });
});

// Verificar OTP clásico con límite de intentos
app.post('/verify-otp', (req, res) => {
  const { email, otp } = req.body;
  const user = users.find(u => u.email === email);
  if (!user || !user.otp || user.otpExpires < Date.now()) {
    return res.status(400).json({ message: 'OTP inválido o expirado' });
  }

  user.otpAttempts = (user.otpAttempts || 0) + 1;
  if (user.otpAttempts > 3) {
    return res.status(429).json({ message: 'Has excedido el número de intentos, solicita un nuevo OTP' });
  }

  if (user.otp !== otp) {
    return res.status(400).json({ message: 'OTP incorrecto' });
  }

  user.otpVerified = true;
  user.otp = null;
  user.otpExpires = null;
  user.otpAttempts = 0;

  res.json({ message: 'OTP verificado, ahora ingresa código Google Authenticator' });
});

// Verificar Google Authenticator (TOTP)
app.post('/verify-totp', (req, res) => {
  const { email, token } = req.body;
  const user = users.find(u => u.email === email);
  if (!user || !user.otpVerified) {
    return res.status(401).json({ message: 'Primero verifica OTP clásico' });
  }
  const verified = speakeasy.totp.verify({
    secret: user.secret,
    encoding: 'base32',
    token,
    window: 1
  });
  if (verified) {
    res.json({ message: 'Autenticación completa, usuario logueado' });
  } else {
    res.status(400).json({ message: 'Código Google Authenticator incorrecto' });
  }
});

app.listen(3000, () => console.log('Backend escuchando en http://localhost:3000'));
