import { z } from 'zod'

export const registrableCourses = ['Operating System', 'Java Programming', 'Software Engineering', 'Automata', 'Microprocessor', 'Database', 'Web Programming'] as const

export const studentInput = z.object({
  fullName: z.string().trim().min(2).max(120),
  ugr: z.string().trim().min(3).max(40),
  department: z.string().trim().max(120).optional().default(''),
  campus: z.string().trim().min(2).max(120),
  phoneNumber: z.string().trim().min(1).max(30),
  registeredCourses: z.array(z.enum(registrableCourses)).min(1),
  courseId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
})
