export type Difficulty = 'beginner' | 'intermediate' | 'advanced'

export interface QuizQuestion {
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

export interface Pitfall {
  title: string
  body: string
}

export interface FirestoreNote {
  concept: string
  firestore: string
  dynamo: string
  difference: string
}

export interface Challenge {
  id: string
  title: string
  difficulty: Difficulty
  prompt: string
  hint: string
  starterCode: string
  solutionCode: string
  tableName: string
  assert: (result: unknown) => { pass: boolean; message: string }
}

export interface SimulatorPreset {
  id: string
  label: string
  env: Record<string, string>
  code: string
}

export interface LearningModule {
  id: string
  number: number
  title: string
  subtitle: string
  difficulty: Difficulty
  summary: string
  theory: { heading: string; body: string; bullets?: string[] }[]
  diagram: 'pk-sk' | 'gsi' | 'lsi' | 'scan-query' | 'crud' | 'transact' | 'pagination' | 'advanced'
  codeSnippet: string
  preset: SimulatorPreset
  schema?: { title: string; description: string; json: string }
  pitfalls: Pitfall[]
  firestoreNotes: FirestoreNote[]
  quiz: QuizQuestion[]
  challengeId?: string
  keyQuestions: { question: string; answer: string }[]
}
