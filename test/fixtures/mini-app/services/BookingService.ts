export class BookingService {
  async createBooking() {
    return { ok: true };
  }

  async cancelBooking(id: string) {
    return { id, cancelled: true };
  }
}

export function useBooking() {
  return { createBooking: () => undefined };
}
