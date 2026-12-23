import { Schema, model, Types, InferSchemaType } from 'mongoose';

export const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];

const applicationSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
    company: { type: String, required: true, trim: true, maxlength: 120 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    url: { type: String, default: '' },
    description: { type: String, default: '', maxlength: 30000 },
    status: { type: String, enum: STATUSES, default: 'saved', index: true },
    requiredSkills: { type: [String], default: [] },
    niceToHaveSkills: { type: [String], default: [] },
    matchedSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    matchScore: { type: Number, min: 0, max: 100, default: 0 },
    extractionSource: { type: String, enum: ['llm', 'fallback'], default: 'fallback' },
    notes: { type: String, default: '', maxlength: 5000 },
    appliedAt: { type: Date },
    jobRef: { type: Types.ObjectId, ref: 'Job' },
  },
  { timestamps: true },
);

applicationSchema.index({ user: 1, createdAt: -1 });

export type ApplicationDoc = InferSchemaType<typeof applicationSchema>;
export const Application = model('Application', applicationSchema);
