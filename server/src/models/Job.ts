import { Schema, model, InferSchemaType } from 'mongoose';

/** Jobs pulled in by connectors. Shared by all users; deduplicated by source + externalId. */
const jobSchema = new Schema(
  {
    source: { type: String, required: true },
    externalId: { type: String, required: true },
    title: { type: String, required: true },
    company: { type: String, required: true },
    url: { type: String, required: true },
    location: { type: String, default: '' },
    tags: { type: [String], default: [] },
    description: { type: String, default: '' },
    publishedAt: { type: Date },
  },
  { timestamps: true },
);

jobSchema.index({ source: 1, externalId: 1 }, { unique: true });
jobSchema.index({ publishedAt: -1 });

export type JobDoc = InferSchemaType<typeof jobSchema>;
export const Job = model('Job', jobSchema);
