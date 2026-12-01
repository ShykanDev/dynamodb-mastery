import type { LearningModule } from '../types'
import { module1, module2, module3, module4 } from './modules1-4'
import { modules5to8 } from './modules5-8'

export const modules: LearningModule[] = [module1, module2, module3, module4, ...modules5to8]

export function getModule(id: string): LearningModule | undefined {
  return modules.find((m) => m.id === id)
}

export function getModuleByNumber(n: number): LearningModule | undefined {
  return modules.find((m) => m.number === n)
}
