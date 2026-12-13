#!/usr/bin/env node
import { executarCli } from './cli-core.js';

const { codigo, saida } = executarCli(process.argv.slice(2));
(codigo === 2 ? process.stderr : process.stdout).write(saida);
process.exitCode = codigo;
