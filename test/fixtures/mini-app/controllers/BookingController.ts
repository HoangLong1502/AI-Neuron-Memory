import { BookingService } from "../services/BookingService";

export class BookingController {
  constructor(private readonly booking = new BookingService()) {}

  create() {
    return this.booking.createBooking();
  }
}
