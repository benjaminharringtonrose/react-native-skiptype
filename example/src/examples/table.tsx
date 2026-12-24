import { type JSX, useState } from 'react';
import {
  fromState,
  type SkiptypeBarOptions,
  type SkiptypeController,
  type SkiptypeProps,
} from 'react-native-skiptype';
import type { z } from 'zod';
import { Card, ChoiceRow, NumberRow, Screen, SwitchRow, Tabs, TextRow } from './parts';
import { TRY, tableSchema } from './schemas';
import { useExample } from './use-example';
import { WaveBar } from './wave-bar';

type Booking = Partial<z.infer<typeof tableSchema>>;

/** The usual bar, with other shapes and the microphone on the right. */
const RESTYLED: SkiptypeBarOptions = {
  styles: {
    bar: { flexDirection: 'row-reverse', borderRadius: 14, borderWidth: 2, paddingLeft: 16 },
    button: { width: 56, height: 56, borderRadius: 10 },
    text: { fontSize: 18, fontWeight: '600' },
  },
};

const LOOKS: Record<string, Pick<SkiptypeProps, 'bar' | 'renderBar'>> = {
  usual: {},
  floating: {},
  glass: {},
  restyled: { bar: RESTYLED },
  own: {
    renderBar: (bar, controller: SkiptypeController) => (
      <WaveBar bar={bar} controller={controller} />
    ),
  },
};

/** Plain React state, filled at once, with five looks for the bar. */
export function TableScreen(): JSX.Element {
  const [booking, setBooking] = useState<Booking>({});
  const skiptype = useExample({ schema: tableSchema, form: fromState(booking, setBooking) });
  const [look, setLook] = useState('usual');
  const { seating, occasion } = tableSchema.shape;

  return (
    <Screen
      controller={skiptype}
      about="Uses plain React state. Pick a look for the bar at the bottom."
      say={TRY.table}
      onClear={() => setBooking({})}
      look={LOOKS[look]}
      floating={look === 'floating' || look === 'glass'}
      glass={look === 'glass'}
    >
      <Tabs
        options={[
          ['usual', 'Usual'],
          ['floating', 'Floating'],
          ['glass', 'Glass'],
          ['restyled', 'Restyled'],
          ['own', 'Your own'],
        ]}
        value={look}
        onChange={setLook}
      />
      <Card>
        <TextRow
          label="Name"
          value={booking.name}
          onChange={(name) => setBooking({ ...booking, name })}
        />
        <NumberRow
          label="Guests"
          value={booking.guests}
          onChange={(guests) => setBooking({ ...booking, guests })}
        />
        <TextRow
          label="Date"
          format="YYYY-MM-DD"
          value={booking.date}
          onChange={(date) => setBooking({ ...booking, date })}
        />
        <TextRow
          label="Time"
          format="HH:MM"
          value={booking.time}
          onChange={(time) => setBooking({ ...booking, time })}
        />
      </Card>
      <Card>
        <ChoiceRow
          label="Seating"
          options={seating.unwrap().options}
          value={booking.seating}
          onToggle={(option, on) => setBooking({ ...booking, seating: on ? option : undefined })}
        />
        <ChoiceRow
          label="Occasion"
          options={occasion.unwrap().options}
          value={booking.occasion}
          onToggle={(option, on) => setBooking({ ...booking, occasion: on ? option : undefined })}
        />
        <SwitchRow
          label="High chair"
          value={booking.highChair}
          onChange={(highChair) => setBooking({ ...booking, highChair })}
        />
        <TextRow
          label="Requests"
          value={booking.requests}
          onChange={(requests) => setBooking({ ...booking, requests })}
        />
      </Card>
    </Screen>
  );
}
