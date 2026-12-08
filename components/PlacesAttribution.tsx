import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import Colors from "@/constants/colors";
import type { Dish, PlacePhotoAuthor } from "@/lib/food-data";
import { safeGoogleMapsUrl, safeHttpsUrl, safeWebUrl } from "@/shared/safe-url";

function open(url: string) {
  return () => { Linking.openURL(url).catch(() => {}); };
}

export function PlaceDetailsAttribution({ dish }: { dish: Dish }) {
  if (!dish.placeId || dish.placeReference) return null;
  return (
    <View style={styles.row}>
      <Text style={styles.provider}>Google Maps</Text>
      {dish.placeAttributions?.map(({ provider, providerUri }) => {
        const href = safeWebUrl(providerUri);
        return (
          <Text
            key={href ?? provider}
            style={[styles.text, href ? styles.link : null]}
            accessibilityRole={href ? "link" : undefined}
            onPress={href ? open(href) : undefined}
          >
            {provider}
          </Text>
        );
      })}
    </View>
  );
}

// Google Places policy: content from Places must be shown with "Google Maps"
// attribution, and photos with their author credit. Only Places-backed dine-out
// cards (those carrying a placeId) need it; curated/fallback dishes do not.
//
// Example dish photos come from Wikimedia Commons instead; their CC licenses
// require author, license (linked), source (linked) and a note that we
// modified the photo (every one is resized and recompressed).
// Chain menu items and their photos come from spoonacular, whose free plan
// requires a backlink to its food API page wherever the data is shown.
// The links work on the swipe card too: a tap on them is claimed by the
// text before the card's pan handler, while a drag still moves the card.
export function PlacesAttribution({ dish }: { dish: Dish }) {
  if (!dish.placeId && !dish.photoCredit && !dish.menuSource) return null;
  const example = dish.photoCredit;
  const licenseUrl = safeWebUrl(example?.licenseUrl);
  const pageUrl = safeWebUrl(example?.pageUrl);
  const googlePhoto = dish.placePhotoCredit;
  const mapsPhotoUrl = safeGoogleMapsUrl(googlePhoto?.googleMapsUri, { allowProtocolRelative: true });
  const authors: PlacePhotoAuthor[] = googlePhoto?.authors ??
    (dish.photoAuthors ?? []).map((displayName) => ({ displayName }));
  return (
    <View style={styles.row}>
      <PlaceDetailsAttribution dish={dish} />
      {dish.menuSource === "spoonacular" ? (
        // The photo is spoonacular's unless the item had none, in which case
        // it is the place's own Google photo with its author credit.
        <Text style={[styles.text, styles.credit]} numberOfLines={1}>
          {dish.placeId ? "· " : ""}
          {dish.photoAuthors ? "Menu:" : "Menu & photo:"}{" "}
          <Text style={styles.link} onPress={open("https://spoonacular.com/food-api")}>
            spoonacular
          </Text>
        </Text>
      ) : example ? (
        <Text style={[styles.text, styles.credit]}>
          {dish.placeId ? "· " : ""}Photo ({example.cropped ? "cropped and resized" : "resized"}): {example.author} ·{" "}
          <Text
            accessibilityRole={licenseUrl ? "link" : undefined}
            style={licenseUrl ? styles.link : undefined}
            onPress={licenseUrl ? open(licenseUrl) : undefined}
          >
            {example.license}
          </Text>{" "}
          ·{" "}
          <Text
            accessibilityRole={pageUrl ? "link" : undefined}
            style={pageUrl ? styles.link : undefined}
            onPress={pageUrl ? open(pageUrl) : undefined}
          >
            Wikimedia Commons
          </Text>
        </Text>
      ) : null}
      {!!mapsPhotoUrl && (
        <Text accessibilityRole="link" style={[styles.text, styles.link]} onPress={open(mapsPhotoUrl)}>
          View original photo
        </Text>
      )}
      {authors.map((author, index) => {
        const authorUrl = safeGoogleMapsUrl(author.uri, { allowProtocolRelative: true });
        const avatarUrl = safeHttpsUrl(author.photoUri, { allowProtocolRelative: true });
        return (
          <View key={authorUrl ?? `${author.displayName}-${index}`} style={styles.author}>
            {!!avatarUrl && <Image source={avatarUrl} cachePolicy="none" style={styles.avatar} />}
            <Text
              style={[styles.text, authorUrl ? styles.link : null]}
              accessibilityRole={authorUrl ? "link" : undefined}
              onPress={authorUrl ? open(authorUrl) : undefined}
            >
              Photo by {author.displayName}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
  },
  credit: {
    flexShrink: 1,
  },
  provider: {
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    color: "white",
  },
  author: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 1,
  },
  avatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  text: {
    fontSize: 12,
    fontFamily: "Poppins_400Regular",
    color: Colors.text,
    flexShrink: 1,
  },
  link: {
    textDecorationLine: "underline",
  },
});
