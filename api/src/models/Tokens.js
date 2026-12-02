const mongoose = require('mongoose');

const tokenSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Se almacena el hash para no guardar el refresh token original en claro.
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    // Identifica todos los tokens que pertenecen a la misma sesión.
    familyId: {
      type: String,
      required: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    replacedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tokens',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Mantiene consultables los tokens usados/revocados para detectar reutilizaciones.
tokenSchema.index({ user: 1, expiresAt: 1 });

module.exports = mongoose.model('Tokens', tokenSchema);
