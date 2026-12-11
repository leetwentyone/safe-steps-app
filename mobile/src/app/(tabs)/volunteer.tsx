import {
  acceptVolunteerRequest,
  completeVolunteerRequest,
  getVolunteerRequestLocation,
  getVolunteerRequests,
  markVolunteerContactMade,
} from '@/services/volunteer-requests';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAssistance } from '@/contexts/assistance-context';
import { useVolunteerAuth } from '@/contexts/volunteer-auth-context';

import type { VolunteerAssistanceRequest } from '@/services/volunteer-requests';

import MapView, { Marker } from 'react-native-maps';

export default function VolunteerScreen() {
  const { volunteer, loading } = useVolunteerAuth();
  useFocusEffect(
    useCallback(() => {
      if (!loading && !volunteer) {
        router.replace('/staff-login');
      }
    }, [loading, volunteer]),
  );

  if (loading || !volunteer) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#333333" />
        <Text style={styles.loadingText}>
          Checking your volunteer login...
        </Text>
      </SafeAreaView>
    );
  }

  return <VolunteerScreenContent />;
}

function VolunteerScreenContent() {

  const { requestId } = useLocalSearchParams<{ requestId?: string }>();

  const { serviceEnabled } = useAssistance();

  const { volunteer, signOut } = useVolunteerAuth();

  const [volunteerAvailable, setVolunteerAvailable] = useState(false);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);

  const [availabilitySaving, setAvailabilitySaving] = useState(false);

  const [liveRequests, setLiveRequests] = useState<VolunteerAssistanceRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(true);

  const [acceptingRequest, setAcceptingRequest] = useState(false);

  const [acceptedRequestLocation, setAcceptedRequestLocation] = useState<{
    requestId: number;
    latitude: number;
    longitude: number;
  } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function loadAvailability() {
        try {
          const { getVolunteerAvailability } = await import(
            '@/services/volunteer-availability'
          );

          const result = await getVolunteerAvailability();

          if (active) {
            setVolunteerAvailable(result.is_available);
          }
        } catch (error) {
          console.error('Unable to load volunteer availability:', error);

          if (active) {
            Alert.alert(
              'Availability problem',
              'We could not retrieve your availability. Please try again.',
            );
          }
        } finally {
          if (active) {
            setAvailabilityLoading(false);
          }
        }
      }

      loadAvailability();

      return () => {
        active = false;
      };
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let isLoading = false;
      let hasCheckedActiveLocation = false;

      async function loadRequests() {
        if (isLoading) {
          return;
        }

        isLoading = true;

        try {
          const requests = await getVolunteerRequests();

if (active && !hasCheckedActiveLocation) {
  const activeRequest = requests.find(
    (item) =>
      item.status === 'accepted' ||
      item.status === 'contacted',
  );

  if (activeRequest) {
    hasCheckedActiveLocation = true;

    try {
      const location = await getVolunteerRequestLocation(activeRequest.id);

      if (
        active &&
        location.location_available &&
        typeof location.latitude === 'number' &&
        typeof location.longitude === 'number'
      ) {
        setAcceptedRequestLocation({
          requestId: activeRequest.id,
          latitude: location.latitude,
          longitude: location.longitude,
        });
      }
        } catch (error) {
          console.error('Unable to refresh accepted request location:', error);
        }
      }
    }

    if (active) {
      setLiveRequests(requests);
    }
        } catch (error) {
          console.error('Unable to load volunteer requests:', error);
        } finally {
          isLoading = false;

          if (active) {
            setRequestsLoading(false);
          }
        }
      }

      loadRequests();

      const interval = setInterval(loadRequests, 5000);

      return () => {
        active = false;
        clearInterval(interval);
      };
    }, []),
  );

  async function handleAvailability() {
    if (availabilityLoading || availabilitySaving) {
      return;
    }

    if (!volunteerAvailable && !serviceEnabled) {
      Alert.alert(
        'Service unavailable',
        'The Safe Steps service is currently switched off by the organiser. You cannot start a shift right now.',
      );
      return;
    }

    if (
      volunteerAvailable &&
      liveRequests.some(
        (item) =>
          item.status === 'accepted' ||
          item.status === 'contacted',
      )
    ) {
      Alert.alert(
        'Active assistance',
        'Please complete or hand over your active assistance request before ending your shift.',
      );
      return;
    }

    setAvailabilitySaving(true);

    try {
      const { updateVolunteerAvailability } = await import(
        '@/services/volunteer-availability'
      );

      const result = await updateVolunteerAvailability(!volunteerAvailable);

      setVolunteerAvailable(result.is_available);

      Alert.alert(
        'Availability updated',
        result.is_available
          ? 'You are now on duty and available for assistance requests.'
          : 'You have ended your volunteer shift.',
      );
    } catch (error) {
      console.error('Unable to update volunteer availability:', error);

      Alert.alert(
        'Availability problem',
        error instanceof Error
          ? error.message
          : 'We could not update your availability. Please try again.',
      );
    } finally {
      setAvailabilitySaving(false);
    }
  }

  async function handleAcceptRequest(requestId: number) {
    if (acceptingRequest) {
      return;
    }

    setAcceptingRequest(true);
    setAcceptedRequestLocation(null);

    let requesterLocationAvailable = false;

    try {
      await acceptVolunteerRequest(requestId);

      try {
        const location = await getVolunteerRequestLocation(requestId);

        if (
          location.location_available &&
          typeof location.latitude === 'number' &&
          typeof location.longitude === 'number'
        ) {
          setAcceptedRequestLocation({
            requestId,
            latitude: location.latitude,
            longitude: location.longitude,
          });

          requesterLocationAvailable = true;
        } else {
          setAcceptedRequestLocation(null);
        }
      } catch (locationError) {
        console.error('Unable to retrieve requester location:', locationError);
        setAcceptedRequestLocation(null);
      }

      const requests = await getVolunteerRequests();
      setLiveRequests(requests);

      Alert.alert(
        'Request accepted',
        requesterLocationAvailable
          ? 'You are now responsible for this assistance request.'
          : 'You are now responsible for this assistance request, but the requester’s GPS location is unavailable.',
      );
    } catch (error) {
      console.error('Unable to accept volunteer request:', error);

      Alert.alert(
        'Unable to accept request',
        error instanceof Error
          ? error.message
          : 'The request could not be accepted. Please try again.',
      );
    } finally {
      setAcceptingRequest(false);
    }
  }

  async function handleContactMade(requestId: number) {
    try {
      await markVolunteerContactMade(requestId);

      const requests = await getVolunteerRequests();
      setLiveRequests(requests);

      Alert.alert(
        'Contact recorded',
        'The request has been updated to show that contact has been made.',
      );
    } catch (error) {
      console.error('Unable to mark contact made:', error);

      Alert.alert(
        'Update problem',
        error instanceof Error
          ? error.message
          : 'We could not update the request. Please try again.',
      );
    }
  }

  async function handleCompleteRequest(requestId: number) {
    try {
      await completeVolunteerRequest(requestId);

      if (acceptedRequestLocation?.requestId === requestId) {
        setAcceptedRequestLocation(null);
      }

      const requests = await getVolunteerRequests();
      setLiveRequests(requests);

      Alert.alert(
        'Assistance completed',
        'The assistance request has been marked as completed.',
      );
    } catch (error) {
      console.error('Unable to complete volunteer request:', error);

      Alert.alert(
        'Completion problem',
        error instanceof Error
          ? error.message
          : 'We could not complete the request. Please try again.',
      );
    }
  }

  async function handleLogout() {
    Alert.alert(
      'Log out',
      'Are you sure you want to log out of your volunteer account?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: async () => {
            try {
              setAcceptedRequestLocation(null);
              await signOut();
              router.replace('/staff-login');
            } catch {
              Alert.alert(
                'Logout problem',
                'There was a problem contacting the server. Your local login has been cleared.',
              );
              router.replace('/staff-login');
            }
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.logo}>SAFE STEPS</Text>
          <Text style={styles.subtitle}>VOLUNTEER AREA</Text>
          <Text style={styles.loggedInText}>
            Logged in as {volunteer?.first_name} {volunteer?.last_name}
          </Text>
        </View>
        <Pressable
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <Text style={styles.logoutButtonText}>
            LOG OUT
          </Text>
        </Pressable>

        <View style={styles.serviceCard}>
          <Text style={styles.sectionLabel}>SERVICE STATUS</Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.greenDot,
                !serviceEnabled && { backgroundColor: '#d00000' },
              ]}
            />
            <Text style={styles.serviceStatus}>
              {serviceEnabled ? 'Safe Steps service is operating' : 'Safe Steps service is switched off'}
            </Text>
          </View>
          <Text style={styles.smallText}>
            {serviceEnabled
              ? 'The service is currently enabled by the organiser.'
              : 'The organiser has temporarily switched off the service.'}
          </Text>
        </View>

        <View style={styles.availabilityCard}>
          <Text style={styles.sectionLabel}>YOUR AVAILABILITY</Text>

          <Text style={styles.availabilityTitle}>
            {volunteerAvailable ? 'YOU ARE ON DUTY' : 'YOU ARE NOT ON DUTY'}
          </Text>

          <Text style={styles.availabilityDescription}>
            {volunteerAvailable
              ? 'You are opted in to receive assistance requests.'
              : 'You will not receive assistance requests until you opt in.'}
          </Text>

          <Pressable
            style={[
              styles.availabilityButton,
              volunteerAvailable && styles.unavailableButton,
            ]}
            onPress={handleAvailability}
            disabled={availabilityLoading || availabilitySaving}
          >
            <Text style={styles.availabilityButtonText}>
              {availabilityLoading
                ? 'CHECKING AVAILABILITY...'
                : availabilitySaving
                  ? 'UPDATING...'
                  : volunteerAvailable
                    ? 'END MY SHIFT'
                    : "YES, I'M AVAILABLE"}
            </Text>
          </Pressable>
        </View>

        <View style={styles.requestsSection}>
          <Text style={styles.sectionHeading}>INCOMING REQUESTS</Text>

          {!volunteerAvailable && liveRequests.length === 0 && (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                Opt in to your volunteer shift to receive new assistance requests.
              </Text>
            </View>
          )}

          {requestsLoading && (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                Loading assistance requests...
              </Text>
            </View>
          )}

          {!requestsLoading &&
            volunteerAvailable &&
            liveRequests.filter((item) => item.status === 'waiting').length === 0 && (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  No new assistance requests at the moment.
                </Text>
              </View>
            )}

          {liveRequests.map((item) => (
            <View
              key={item.id}
              style={[
                item.status === 'waiting' ? styles.requestCard : styles.activeCard,
                String(item.id) === requestId && styles.highlightedRequest,
              ]}
            >
              <Text style={styles.requestLabel}>
                {item.status === 'waiting'
                  ? 'NEW ASSISTANCE REQUEST'
                  : 'ACTIVE ASSISTANCE'}
              </Text>

              <Text style={styles.requestTitle}>
                {item.status === 'waiting'
                  ? 'Someone needs assistance'
                  : item.status === 'accepted'
                    ? 'Request accepted'
                    : 'Contact made'}
              </Text>

              <Text style={styles.requestDescription}>
                A member of the public has requested help.
              </Text>

              <View style={styles.detailDivider} />

              <Text style={styles.detailLabel}>REQUEST LOCATION</Text>
              <Text style={styles.detailValue}>
                {item.location_label}
              </Text>

              {acceptedRequestLocation?.requestId === item.id && (
                <View style={styles.mapContainer}>
                  <Text style={styles.detailLabel}>
                    REQUESTER'S GPS LOCATION
                  </Text>

                  <MapView
                    style={styles.requestMap}
                    initialRegion={{
                      latitude: acceptedRequestLocation.latitude,
                      longitude: acceptedRequestLocation.longitude,
                      latitudeDelta: 0.005,
                      longitudeDelta: 0.005,
                    }}
                  >
                    <Marker
                      coordinate={{
                        latitude: acceptedRequestLocation.latitude,
                        longitude: acceptedRequestLocation.longitude,
                      }}
                      title="Requester location"
                      description="Location shared with you by Safe Steps"
                    />
                  </MapView>
                </View>
              )}

              <Text style={styles.detailLabel}>REQUEST REFERENCE</Text>
              <Text style={styles.detailValue}>
                {item.id}
              </Text>

              {item.status === 'waiting' && volunteerAvailable && (
                <Pressable
                  style={styles.acceptButton}
                  onPress={() => handleAcceptRequest(item.id)}
                  disabled={acceptingRequest}
                >
                  <Text style={styles.acceptButtonText}>
                    {acceptingRequest ? 'ACCEPTING...' : 'ACCEPT REQUEST'}
                  </Text>
                </Pressable>
              )}

              {item.status === 'accepted' && (
                <>
                  <Text style={styles.progressText}>
                    You have accepted this request. Contact the requester to arrange assistance.
                  </Text>

                  <Pressable
                    style={styles.contactMadeButton}
                    onPress={() => handleContactMade(item.id)}
                  >
                    <Text style={styles.actionButtonText}>
                      MARK CONTACT MADE
                    </Text>
                  </Pressable>
                </>
              )}

              {item.status === 'contacted' && (
                <>
                  <Text style={styles.progressText}>
                    Contact has been made. Assistance is still in progress.
                  </Text>

                  <Pressable
                    style={styles.completeButton}
                    onPress={() => handleCompleteRequest(item.id)}
                  >
                    <Text style={styles.actionButtonText}>
                      MARK ASSISTANCE COMPLETED
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
          ))}
        </View>

        <View style={styles.emergencyNote}>
          <Text style={styles.emergencyText}>
            Remember: Safe Steps is not an emergency service. Call 999 if
            someone is in immediate danger.
          </Text>
        </View>

        <Text style={styles.footer}>
          Safe Steps · Volunteer support
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#333333',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingVertical: 28,
  },
  header: {
    alignItems: 'center',
    marginBottom: 28,
  },
  logo: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: 2,
    color: '#173B57',
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#526575',
    marginTop: 7,
  },
  loggedInText: {
    fontSize: 13,
    color: '#333333',
    marginTop: 10,
  },
  logoutButton: {
    marginTop: 5,
    marginBottom: 15,
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: '#333333',
    borderRadius: 8,
  },

  logoutButtonText: {
    color: '#333333',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  serviceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    marginBottom: 18,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#71808D',
    marginBottom: 12,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  greenDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#238B57',
  },
  serviceStatus: {
    fontSize: 16,
    fontWeight: '700',
    color: '#238B57',
  },
  smallText: {
    fontSize: 12,
    lineHeight: 19,
    color: '#71808D',
    marginTop: 9,
  },
  availabilityCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    marginBottom: 28,
  },
  availabilityTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#173B57',
    textAlign: 'center',
  },
  availabilityDescription: {
    fontSize: 14,
    lineHeight: 21,
    color: '#526575',
    textAlign: 'center',
    marginTop: 9,
    marginBottom: 20,
  },
  availabilityButton: {
    width: '100%',
    backgroundColor: '#238B57',
    borderRadius: 12,
    paddingVertical: 19,
    alignItems: 'center',
  },
  unavailableButton: {
    backgroundColor: '#526575',
  },
  availabilityButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1,
  },
  requestsSection: {
    marginBottom: 24,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: '#173B57',
    marginBottom: 13,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 21,
    color: '#71808D',
    textAlign: 'center',
  },
  requestCard: {
    backgroundColor: '#FFF4DC',
    borderRadius: 14,
    padding: 20,
  },
  highlightedRequest: {
    borderWidth: 3,
    borderColor: '#000000',
  },
  requestLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#A56A10',
    marginBottom: 10,
  },
  requestTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#173B57',
  },
  requestDescription: {
    fontSize: 14,
    lineHeight: 21,
    color: '#526575',
    marginTop: 9,
  },
  acceptButton: {
    backgroundColor: '#238B57',
    borderRadius: 10,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  acceptButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  activeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#DCE4EA',
  },
  activeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  activeHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#173B57',
  },
  activeBadge: {
    backgroundColor: '#E5F5EC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  activeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#176B40',
  },
  requesterName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#173B57',
  },
  detailDivider: {
    height: 1,
    backgroundColor: '#E3E9EE',
    marginVertical: 18,
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#71808D',
    marginBottom: 5,
  },
  detailValue: {
    fontSize: 15,
    color: '#173B57',
    marginBottom: 15,
  },
  progressHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: '#173B57',
    marginBottom: 15,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 13,
  },
  progressDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#D99A24',
  },
  progressDotComplete: {
    backgroundColor: '#238B57',
  },
  progressText: {
    fontSize: 14,
    color: '#526575',
  },
  contactButton: {
    backgroundColor: '#173B57',
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 12,
  },
  contactMadeButton: {
    backgroundColor: '#238B57',
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 12,
  },
  completeButton: {
    backgroundColor: '#238B57',
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 12,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  completedMessage: {
    backgroundColor: '#E5F5EC',
    padding: 14,
    borderRadius: 10,
    marginTop: 15,
  },
  completedMessageText: {
    color: '#176B40',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  resetButton: {
    alignItems: 'center',
    padding: 12,
    marginTop: 8,
  },
  resetButtonText: {
    color: '#71808D',
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  emergencyNote: {
    backgroundColor: '#FFFFFF',
    borderLeftWidth: 4,
    borderLeftColor: '#D93636',
    padding: 15,
    borderRadius: 10,
  },
  emergencyText: {
    fontSize: 13,
    lineHeight: 20,
    color: '#526575',
  },
  volunteerOption: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE3E8',
    borderRadius: 10,
    padding: 14,
    marginTop: 8,
  },
  selectedVolunteerOption: {
    borderColor: '#176B40',
    borderWidth: 2,
    backgroundColor: '#E5F5EC',
  },
  volunteerOptionText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#263746',
    marginBottom: 5,
  },
  footer: {
    textAlign: 'center',
    fontSize: 12,
    color: '#8795A1',
    marginTop: 25,
  },
  mapContainer: {
    marginBottom: 18,
  },

  requestMap: {
    width: '100%',
    height: 260,
    borderRadius: 12,
  },
});
