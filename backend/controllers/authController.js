const { randomBytes } = require('node:crypto');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const { OAuth2Client } = require('google-auth-library');
const { findUserByEmail, findUserByUsername, generateUniqueUsername } = require('../services/authService');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// @desc    Registrar usuario
// @route   POST /api/auth/register
const registerUser = async (req, res) => {
  const { nombre, email, password, role, username } = req.body;

  if (!nombre || !email || !password) {
    return res.status(400).json({ mensaje: 'Complete todos los campos requeridos.' });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const userExists = await findUserByEmail(normalizedEmail);
    if (userExists) {
      return res.status(400).json({ mensaje: 'Este email ya está registrado. Usá otro email o iniciá sesión.' });
    }

    let finalUsername = "";
    if (username && username.trim()) {
      const cleanUsername = username.trim().toLowerCase();
      const usernameExists = await findUserByUsername(cleanUsername);
      if (usernameExists) {
        return res.status(400).json({ mensaje: `El nombre de usuario @${cleanUsername} ya está en uso. Elegí otro.` });
      }
      finalUsername = cleanUsername;
    } else {
      // Generar automáticamente un username único para cualquier usuario (Fan, Artista, Productor)
      finalUsername = await generateUniqueUsername(nombre);
    }

    // Role defaults to client if not specified or invalid
    const assignedRole = ['client', 'producer', 'artist'].includes(role) ? role : 'client';
    const userData = {
      nombre: nombre.trim(),
      email: normalizedEmail,
      password,
      role: assignedRole,
      username: finalUsername,
      ...(assignedRole === 'artist' && { onboardingCompleted: false })
    };

    const user = await User.create(userData);

    res.status(201).json({
      _id: user._id,
      nombre: user.nombre,
      email: user.email,
      username: user.username,
      role: user.role,
      onboardingCompleted: user.onboardingCompleted,
      token: generateToken(user._id, user.role)
    });
  } catch (error) {
    console.error("[registerUser] Error:", error);
    if (error.code === 11000) {
      return res.status(400).json({ mensaje: 'El email o nombre de usuario ya está registrado.' });
    }
    res.status(500).json({ mensaje: 'Error interno al registrar la cuenta.' });
  }
};

// @desc    Login de usuario
// @route   POST /api/auth/login
const loginUser = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ mensaje: 'Por favor, ingrese email y contraseña' });
  }

  try {
    const user = await User.findOne({ email }).select('+password');
    if (user && (await user.matchPassword(password))) {
      // Verificar si está suspendido
      if (user.isSuspended) {
        return res.status(403).json({ mensaje: 'Su cuenta ha sido suspendida. Contacte soporte.' });
      }

      res.json({
        _id: user._id,
        nombre: user.nombre,
        email: user.email,
        username: user.username,
        role: user.role,
        favoritos: user.favoritos,
        avatarUrl: user.avatarUrl || user.fotoPerfil || user.avatar || null,
        avatarColor: user.avatarColor,
        onboardingCompleted: user.onboardingCompleted,
        token: generateToken(user._id, user.role)
      });
    } else {
      return res.status(401).json({ mensaje: 'Email o contraseña incorrectos' });
    }
  } catch (error) {
    res.status(500).json({ mensaje: 'Error interno del servidor' });
  }
};

// @desc    Login/Registro con Google
// @route   POST /api/auth/google
const googleLogin = async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID?.trim()) {
    return res.status(503).json({ mensaje: 'El inicio de sesión con Google no está disponible.' });
  }
  const { credential } = req.body;

  if (typeof credential !== 'string' || !credential) {
    return res.status(400).json({ mensaje: 'No se recibió credencial de Google' });
  }

  try {
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      return res.status(401).json({ mensaje: 'Google debe verificar tu correo para iniciar sesión.' });
    }

    const email = payload.email.trim().toLowerCase();
    const googleSub = payload.sub;
    let user = await User.findOne({ googleSub });

    if (!user) {
      // Las cuentas de correo existentes no están verificadas por VOY.
      if (await findUserByEmail(email)) {
        return res.status(409).json({ mensaje: 'Ya existe una cuenta de VOY con ese correo. Iniciá sesión con correo y contraseña.' });
      }
      const nombre = payload.name?.trim() || email.split('@')[0];
      user = await User.create({
        nombre,
        email,
        googleSub,
        username: await generateUniqueUsername(nombre),
        password: randomBytes(32).toString('hex'),
        avatar: payload.picture || null,
        avatarUrl: payload.picture || null,
        fotoPerfil: payload.picture || null,
        role: 'client',
        onboardingCompleted: false
      });
    }

    if (user.isSuspended) {
      return res.status(403).json({ mensaje: 'Su cuenta ha sido suspendida. Contacte al administrador.' });
    }

    res.json({
      _id: user._id,
      nombre: user.nombre,
      email: user.email,
      role: user.role || 'client',
      avatar: user.avatar || user.fotoPerfil || user.avatarUrl || null,
      avatarUrl: user.avatarUrl || user.fotoPerfil || user.avatar || null,
      isPendingApproval: user.isPendingApproval,
      onboardingCompleted: user.role === 'artist' ? user.onboardingCompleted : !!user.onboardingCompleted,
      token: generateToken(user._id, user.role || 'client')
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ mensaje: 'La cuenta acaba de cambiar. Intentá iniciar sesión de nuevo.' });
    }
    console.error('No se pudo iniciar sesión con Google:', error.name);
    res.status(401).json({ mensaje: 'No se pudo validar el inicio de sesión con Google.' });
  }
};

module.exports = { registerUser, loginUser, googleLogin };