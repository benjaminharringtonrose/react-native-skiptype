import { type JSX, useState } from 'react';
import { Text } from 'react-native';
import { fromState } from 'react-native-skiptype';
import type { z } from 'zod';
import { usePalette } from '../theme';
import { Card, ChoiceRow, NumberRow, Screen, SwitchRow, styles, TextRow, toggle } from './parts';
import { pizzaSchema, TRY } from './schemas';
import { useExample } from './use-example';

type Order = z.infer<typeof pizzaSchema>;
const EMPTY: Order = { toppings: [], address: {} };

/** A list to add to and take from, and an address inside the order. */
export function PizzaScreen(): JSX.Element {
  const [order, setOrder] = useState(EMPTY);
  const skiptype = useExample({
    schema: pizzaSchema,
    form: fromState(order, setOrder),
    // Card numbers are left out by default. This hides the reminder.
    fields: { cardNumber: false },
  });
  const theme = usePalette();
  const { size, crust, toppings, payment } = pizzaSchema.shape;
  const setAddress = (part: Order['address']) =>
    setOrder({ ...order, address: { ...order.address, ...part } });

  return (
    <Screen
      controller={skiptype}
      about="Has a list you can add to and take from, and an address inside the order."
      say={TRY.pizza}
      onClear={() => setOrder(EMPTY)}
    >
      <Card>
        <ChoiceRow
          label="Size"
          options={size.unwrap().options}
          value={order.size}
          onToggle={(option, on) => setOrder({ ...order, size: on ? option : undefined })}
        />
        <ChoiceRow
          label="Crust"
          options={crust.unwrap().options}
          value={order.crust}
          onToggle={(option, on) => setOrder({ ...order, crust: on ? option : undefined })}
        />
        <ChoiceRow
          label="Toppings"
          options={toppings.element.options}
          value={order.toppings}
          onToggle={(option, on) =>
            setOrder({ ...order, toppings: toggle(order.toppings, option, on) })
          }
        />
        <NumberRow
          label="Quantity"
          value={order.quantity}
          onChange={(quantity) => setOrder({ ...order, quantity })}
        />
      </Card>
      <Card>
        <TextRow
          label="Street"
          value={order.address.street}
          onChange={(street) => setAddress({ street })}
        />
        <TextRow
          label="City"
          value={order.address.city}
          onChange={(city) => setAddress({ city })}
        />
        <TextRow
          label="Postcode"
          value={order.address.postcode}
          onChange={(postcode) => setAddress({ postcode })}
        />
        <SwitchRow
          label="Leave at door"
          value={order.leaveAtDoor}
          onChange={(leaveAtDoor) => setOrder({ ...order, leaveAtDoor })}
        />
        <ChoiceRow
          label="Payment"
          options={payment.unwrap().options}
          value={order.payment}
          onToggle={(option, on) => setOrder({ ...order, payment: on ? option : undefined })}
        />
        {order.payment === 'card' && (
          <>
            <TextRow
              label="Card number"
              keyboard="number-pad"
              autoComplete="cc-number"
              value={order.cardNumber}
              onChange={(cardNumber) => setOrder({ ...order, cardNumber })}
            />
            <Text style={[styles.about, styles.note, { color: theme.muted }]}>
              Type this one. Skiptype never fills in card numbers. This is only a demo, so don’t use
              a real card.
            </Text>
          </>
        )}
      </Card>
    </Screen>
  );
}
