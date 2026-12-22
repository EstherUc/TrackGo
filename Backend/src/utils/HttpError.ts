
// Clase personalizada para gestionar los errores HTTP
export class HttpError extends Error {

    status: number; //código de estado HTTP del error

    constructor(status: number, message: string){
        super(message);             // inicializar el mensaje de la clase error
        this.name = "HttpError";    // identificar el tipo de error
        this.status = status;       // asignar el código de estado HTTP
    } 
}