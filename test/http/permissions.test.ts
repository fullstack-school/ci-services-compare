import { permissionTests } from '../permissions.ts';

// Runs against an API that is already up: the service-container and Compose jobs start it first.
const url = process.env.API_URL ?? 'http://localhost:3000';
permissionTests(() => url);
