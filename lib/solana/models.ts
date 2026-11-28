import mongoose, { Schema, type Model } from 'mongoose'

const solanaAttendanceAnchorSchema = new Schema({
  attendanceRecordId: { type: Schema.Types.ObjectId, required: true, unique: true },
  commitment: { type: String, required: true },
  status: { type: String, enum: ['PENDING', 'CONFIRMED', 'FAILED'], required: true, default: 'PENDING' },
  attempts: { type: Number, required: true, default: 0 },
  signature: String,
  lastError: String,
  confirmedAt: Date,
}, { timestamps: true })

export const SolanaAttendanceAnchor = (mongoose.models.SolanaAttendanceAnchor || mongoose.model('SolanaAttendanceAnchor', solanaAttendanceAnchorSchema)) as Model<any>
